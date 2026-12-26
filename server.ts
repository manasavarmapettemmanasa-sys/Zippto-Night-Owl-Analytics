import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import AdmZip from 'adm-zip';
import archiver from 'archiver';
import * as XLSX from 'xlsx';
import { parse as parseCsv } from 'csv-parse/sync';
import { createServer as createViteServer } from 'vite';
import {
  buildEmptySnapshot,
  buildSqlExportBundle,
  buildSqlResultsCsv,
  buildSqlValidationMarkdownReport,
  computeAnalyticsSnapshot,
  queryExplorer,
} from './server/analytics.js';
import {
  buildIndependentAudit,
  IndependentAuditReport,
  renderIndependentAuditMarkdown,
} from './server/independentAudit.js';
import { LoadedDataset, processDatasetDirectory } from './server/pipeline.js';
import {
  buildUnitEconomicsCsv,
  buildUnitEconomicsMarkdownReport,
  buildUnitEconomicsSqlBundle,
} from './server/unitEconomics.js';
import {
  buildExperimentCsv,
  buildExperimentMarkdownReport,
  buildExperimentSqlBundle,
} from './server/experiment.js';
import {
  buildForecastCsv,
  buildForecastMarkdownReport,
  buildForecastSqlBundle,
} from './server/forecasting.js';
import {
  buildDataDictionaryCsv,
  buildDaxFile,
  buildLayoutSpecsMarkdown,
  buildPowerBiSmallTables,
  getPowerBiMetadata,
  writePowerBiFactCsvsToDir,
} from './server/powerbi.js';
import { askZipttoAi } from './server/ai.js';
import { DashboardFilters, ExperimentGroupFilter, OrderType } from './shared/types.js';

const PORT = 3000;
const DATA_ROOT = path.resolve(process.cwd(), 'data');
const UPLOAD_TMP = path.join(DATA_ROOT, 'tmp');
const RAW_DIR = path.join(DATA_ROOT, 'raw');
const PROCESSED_DIR = path.join(DATA_ROOT, 'processed');

fs.mkdirSync(UPLOAD_TMP, { recursive: true });
fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(PROCESSED_DIR, { recursive: true });

let currentDataset: LoadedDataset | null = null;
let currentStatus: 'empty' | 'processing' | 'ready' | 'error' = 'empty';
let currentError: string | null = null;
let currentProgressMsg: string | null = null;
let lastUploadState: 'idle' | 'processing' | 'succeeded' | 'failed' = 'idle';
let lastUploadError: string | null = null;
let cachedIndependentAudit: { report: IndependentAuditReport; uniqueRefundRowsCsv: string } | null = null;

function getIndependentAudit() {
  if (!cachedIndependentAudit) {
    cachedIndependentAudit = buildIndependentAudit(RAW_DIR, PROCESSED_DIR);
  }
  return cachedIndependentAudit;
}

const EXPECTED_RAW_FILES = [
  'orders.csv',
  'customers.csv',
  'stores.csv',
  'riders.csv',
  'experiment_assignment.csv',
  'cost_sheet.json',
  'cost_rider_by_hour.csv',
  'questions.md',
  'README.md',
] as const;

const ALLOWED_UPLOAD_EXTENSIONS = new Set(['.zip', '.csv', '.json', '.md', '.txt']);
const ALLOWED_EXTRACTED_EXTENSIONS = new Set(['.csv', '.json', '.md', '.txt']);
const MAX_ZIP_ENTRIES = 200;
const MAX_ZIP_TOTAL_UNCOMPRESSED_BYTES = 500 * 1024 * 1024; // 500 MB safety ceiling
const MAX_CHUNKS_PER_FILE = 1000;

function isInsideDir(targetPath: string, baseDir: string): boolean {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  return resolvedTarget.startsWith(resolvedBase + path.sep);
}

const MAX_ZIP_NESTING_DEPTH = 1;

function isValidZipMagic(filePath: string): boolean {
  const fd = fs.openSync(filePath, 'r');
  const magic = Buffer.alloc(4);
  try {
    const read = fs.readSync(fd, magic, 0, 4, 0);
    return read >= 2 && magic[0] === 0x50 && magic[1] === 0x4b;
  } finally {
    fs.closeSync(fd);
  }
}

// Safe zip extraction preventing path traversal (Zip Slip), symlinks, unsafe extensions, and zip bombs.
// Also supports nested folders and 1 level of nested .zip archive inside a wrapper ZIP.
function safeExtractZip(zipPath: string, destDir: string, depth = 0, budget?: { bytes: number; entries: number }): string[] {
  const zip = new AdmZip(zipPath);
  const entries = zip.getEntries();
  const state = budget ?? { bytes: 0, entries: 0 };
  if (state.entries + entries.length > MAX_ZIP_ENTRIES) {
    throw new Error(`Archive rejected: exceeds maximum allowed entry count (${MAX_ZIP_ENTRIES}).`);
  }
  state.entries += entries.length;

  const extracted: string[] = [];
  const skippedUnsafe: string[] = [];
  const resolvedDest = path.resolve(destDir);

  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const rawName = entry.entryName;
    if (rawName.includes('\0')) {
      throw new Error('Unsafe archive entry rejected (null byte in filename).');
    }
    const entryName = rawName.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!entryName || /^[a-zA-Z]:/.test(entryName)) {
      throw new Error(`Unsafe archive entry rejected: ${rawName}`);
    }
    const baseName = path.basename(entryName);
    if (
      entryName.startsWith('__MACOSX') ||
      entryName.includes('/__MACOSX/') ||
      baseName.startsWith('._') ||
      baseName.toLowerCase() === '.ds_store' ||
      baseName.toLowerCase() === 'thumbs.db'
    ) {
      continue;
    }
    // Reject symlink entries (UNIX S_IFLNK = 0o120000 stored in upper 16 bits of external attributes)
    const unixMode = (entry.header.attr >>> 16) & 0o170000;
    if (unixMode === 0o120000) {
      throw new Error(`Unsafe archive entry rejected (symbolic link not allowed): ${entryName}`);
    }

    const segments = entryName.split('/');
    if (segments.some((s) => s === '..')) {
      throw new Error(`Unsafe archive entry rejected (path traversal): ${entryName}`);
    }
    const targetPath = path.resolve(resolvedDest, entryName);
    if (!targetPath.startsWith(resolvedDest + path.sep)) {
      throw new Error(`Unsafe archive entry rejected: ${entryName}`);
    }

    const ext = path.extname(baseName).toLowerCase();
    const declaredSize = Number(entry.header.size || 0);
    if (declaredSize < 0 || state.bytes + declaredSize > MAX_ZIP_TOTAL_UNCOMPRESSED_BYTES) {
      throw new Error('Archive rejected: uncompressed data exceeds the 500 MB safety limit.');
    }

    // Allow 1 level of nested .zip extraction (e.g., wrapper.zip -> ziptto_raw.zip -> 9 CSV/JSON/MD files)
    if (ext === '.zip' && depth < MAX_ZIP_NESTING_DEPTH) {
      const nestedData = entry.getData();
      state.bytes += nestedData.length;
      if (state.bytes > MAX_ZIP_TOTAL_UNCOMPRESSED_BYTES) {
        throw new Error('Archive rejected: uncompressed data exceeds the 500 MB safety limit.');
      }
      const nestedTmpPath = path.resolve(resolvedDest, `__nested_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.zip`);
      const nestedOutDir = path.resolve(resolvedDest, `nested_${path.basename(baseName, '.zip').replace(/[^a-zA-Z0-9._-]/g, '_')}`);
      if (!isInsideDir(nestedTmpPath, resolvedDest) || !isInsideDir(nestedOutDir, resolvedDest)) {
        throw new Error(`Unsafe nested archive path rejected: ${entryName}`);
      }
      fs.writeFileSync(nestedTmpPath, nestedData);
      try {
        if (isValidZipMagic(nestedTmpPath)) {
          fs.mkdirSync(nestedOutDir, { recursive: true });
          const innerExtracted = safeExtractZip(nestedTmpPath, nestedOutDir, depth + 1, state);
          extracted.push(...innerExtracted);
        }
      } finally {
        if (fs.existsSync(nestedTmpPath)) fs.unlinkSync(nestedTmpPath);
      }
      continue;
    }

    if (!ALLOWED_EXTRACTED_EXTENSIONS.has(ext)) {
      skippedUnsafe.push(baseName);
      continue;
    }

    const data = entry.getData();
    state.bytes += data.length;
    if (state.bytes > MAX_ZIP_TOTAL_UNCOMPRESSED_BYTES) {
      throw new Error('Archive rejected: uncompressed data exceeds the 500 MB safety limit.');
    }

    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, data);
    extracted.push(baseName);
  }

  if (extracted.length === 0 && skippedUnsafe.length > 0 && depth === 0) {
    throw new Error(
      `Archive contains no supported dataset files (.csv, .json, .md, .txt). Unsupported entries ignored: ${skippedUnsafe.slice(0, 8).join(', ')}.`
    );
  }
  return extracted;
}

function validateSafeExternalDatasetUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error('Configured ORIGINAL_DATASET_URL must use https://.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host === '169.254.169.254' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^169\.254\./.test(host)
  ) {
    throw new Error('Configured ORIGINAL_DATASET_URL points to a blocked internal/loopback host.');
  }
  return parsed;
}

function clearDirectory(dir: string) {
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  fs.mkdirSync(dir, { recursive: true });
}

function parseFilters(query: Request['query']): DashboardFilters {
  const city = typeof query.city === 'string' && query.city ? query.city : undefined;
  const dateFrom = typeof query.dateFrom === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(query.dateFrom) ? query.dateFrom : undefined;
  const dateTo = typeof query.dateTo === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(query.dateTo) ? query.dateTo : undefined;
  const week = typeof query.week === 'string' && query.week ? query.week : undefined;
  const ot = typeof query.orderType === 'string' ? query.orderType : undefined;
  const orderType: OrderType | undefined = ot === 'night' || ot === 'day' || ot === 'all' ? ot : undefined;
  const eg = typeof query.experimentGroup === 'string' ? query.experimentGroup : undefined;
  const experimentGroup: ExperimentGroupFilter | undefined =
    eg === 'treatment' || eg === 'control' || eg === 'unassigned' || eg === 'all' ? eg : undefined;
  return { city, dateFrom, dateTo, week, orderType, experimentGroup };
}

async function runIngestion(sourceLabel: string) {
  currentStatus = 'processing';
  currentError = null;
  currentProgressMsg = 'Initializing ingestion pipeline...';
  try {
    const ds = await processDatasetDirectory(RAW_DIR, PROCESSED_DIR, sourceLabel, (msg) => {
      currentProgressMsg = msg;
    });
    currentDataset = ds;
    cachedIndependentAudit = null;
    currentStatus = 'ready';
    currentProgressMsg = null;
    lastUploadState = 'succeeded';
    lastUploadError = null;
  } catch (err) {
    currentDataset = null;
    cachedIndependentAudit = null;
    currentStatus = 'error';
    currentError = err instanceof Error ? err.message : String(err);
    currentProgressMsg = null;
    lastUploadState = 'failed';
    lastUploadError = currentError;
  }
}

function safeRmSync(dir: string) {
  try {
    if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    // ignore cleanup errors
  }
}

/**
 * Validates and ingests a staged dataset directory FIRST before touching RAW_DIR or PROCESSED_DIR.
 * Replaces live directories using atomic fs.renameSync swaps with automatic rollback on failure.
 * If ingestion or swap fails, the previous working dataset (disk + memory) is preserved intact.
 */
async function runStagedIngestionAndSwap(
  stagedRawDir: string,
  sourceLabel: string,
  cleanupRoot?: string
): Promise<boolean> {
  const prevDataset = currentDataset;
  const prevStatus = currentStatus;
  const prevError = currentError;

  const swapId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const stagedProcDir = path.resolve(DATA_ROOT, `.proc_stage_${swapId}`);
  const stagedRawMoveDir = path.resolve(DATA_ROOT, `.raw_stage_${swapId}`);
  const rawBackupDir = path.resolve(DATA_ROOT, `.raw_rollback_${swapId}`);
  const procBackupDir = path.resolve(DATA_ROOT, `.proc_rollback_${swapId}`);

  lastUploadState = 'processing';
  lastUploadError = null;
  currentProgressMsg = 'Validating & processing staged dataset before replacing active data...';

  // Keep previous working status readable when a dataset is already live; show processing when empty/error
  if (!prevDataset) {
    currentStatus = 'processing';
    currentError = null;
  }

  let rawMovedToBackup = false;
  let newRawMovedIn = false;
  let procMovedToBackup = false;
  let newProcMovedIn = false;

  try {
    fs.mkdirSync(stagedProcDir, { recursive: true });
    // Stage 1: Run the complete streaming pipeline on the STAGED directory (RAW_DIR untouched!)
    const ds = await processDatasetDirectory(stagedRawDir, stagedProcDir, sourceLabel, (msg) => {
      currentProgressMsg = msg;
    });
    if (!ds || ds.orders.length === 0) {
      throw new Error('Staged dataset produced 0 cleaned delivered orders. Previous dataset was preserved.');
    }

    // Stage 2: Move staged raw directory onto same DATA_ROOT filesystem for atomic renameSync swap
    currentProgressMsg = 'Ingestion verified. Atomically swapping dataset into active storage...';
    fs.cpSync(stagedRawDir, stagedRawMoveDir, { recursive: true });

    // Stage 3: Atomic directory swap with full rollback tracking
    if (fs.existsSync(RAW_DIR)) {
      fs.renameSync(RAW_DIR, rawBackupDir);
      rawMovedToBackup = true;
    }
    fs.renameSync(stagedRawMoveDir, RAW_DIR);
    newRawMovedIn = true;

    if (fs.existsSync(PROCESSED_DIR)) {
      fs.renameSync(PROCESSED_DIR, procBackupDir);
      procMovedToBackup = true;
    }
    fs.renameSync(stagedProcDir, PROCESSED_DIR);
    newProcMovedIn = true;

    // Update cleaned CSV pointer to the newly swapped live PROCESSED_DIR path
    const liveCleanedPath = path.join(PROCESSED_DIR, 'cleaned_orders.csv');
    ds.cleanedCsvPath = fs.existsSync(liveCleanedPath) ? liveCleanedPath : null;

    // Commit in-memory state only after disk swap fully succeeds
    currentDataset = ds;
    cachedIndependentAudit = null;
    currentStatus = 'ready';
    currentError = null;
    currentProgressMsg = null;
    lastUploadState = 'succeeded';
    lastUploadError = null;

    // Safe cleanup of rollback backups & temp staging dirs
    safeRmSync(rawBackupDir);
    safeRmSync(procBackupDir);
    if (cleanupRoot) safeRmSync(cleanupRoot);
    return true;
  } catch (err) {
    // Roll back any partial filesystem swap
    try {
      if (newProcMovedIn && fs.existsSync(PROCESSED_DIR)) safeRmSync(PROCESSED_DIR);
      if (procMovedToBackup && fs.existsSync(procBackupDir)) fs.renameSync(procBackupDir, PROCESSED_DIR);
    } catch {
      // best effort rollback
    }
    try {
      if (newRawMovedIn && fs.existsSync(RAW_DIR)) safeRmSync(RAW_DIR);
      if (rawMovedToBackup && fs.existsSync(rawBackupDir)) fs.renameSync(rawBackupDir, RAW_DIR);
    } catch {
      // best effort rollback
    }
    safeRmSync(stagedProcDir);
    safeRmSync(stagedRawMoveDir);
    if (cleanupRoot) safeRmSync(cleanupRoot);

    const msg = err instanceof Error ? err.message : String(err);
    const preservedNote = prevDataset
      ? ' Previous working dataset was preserved intact.'
      : ' Existing storage directory was left untouched.';
    lastUploadState = 'failed';
    lastUploadError = `${msg}${preservedNote}`;
    currentProgressMsg = null;

    if (prevDataset) {
      currentDataset = prevDataset;
      currentStatus = prevStatus;
      currentError = prevError;
    } else {
      currentStatus = 'error';
      currentError = lastUploadError;
    }
    return false;
  }
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_TMP),
  filename: (_req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}_${safeName}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 250 * 1024 * 1024, files: 20 }, // 250MB max for 340k+ row datasets
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Auto-load dataset if already present in data/raw on boot
  const existingRaw = fs.readdirSync(RAW_DIR).filter((f) => !f.startsWith('.'));
  if (existingRaw.length > 0) {
    void runIngestion(`Local archive (${existingRaw.length} files)`);
  }

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, status: currentStatus });
  });

  // --- Chunked Upload & Async Ingestion (eliminates reverse-proxy body limits & 30s timeouts) ---
  app.get('/api/upload/status', (_req: Request, res: Response) => {
    const fileInventory = currentDataset?.fileInventory ?? [];
    const filesPresent = fileInventory.filter((f) => f.present).length;
    const missingFiles = currentDataset
      ? fileInventory.filter((f) => !f.present).map((f) => f.expectedName)
      : [...EXPECTED_RAW_FILES];
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.json({
      status: currentStatus,
      uploadState: lastUploadState,
      uploadError: lastUploadError,
      progress: currentProgressMsg,
      error: currentError,
      sourceLabel: currentDataset?.sourceLabel ?? null,
      filesPresent,
      totalExpected: EXPECTED_RAW_FILES.length,
      missingFiles,
      rawOrderRows: currentDataset?.cleaningReport.originalOrderRows ?? 0,
      cleanedDeliveredRows: currentDataset?.cleaningReport.finalCleanedDeliveredAll16Weeks ?? 0,
      postLaunchDeliveredRows: currentDataset?.cleaningReport.finalCleanedDeliveredSinceLaunch ?? 0,
    });
  });

  app.post('/api/upload/init', (_req: Request, res: Response) => {
    try {
      const uploadId = `up_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      const sessionDir = path.resolve(UPLOAD_TMP, uploadId);
      if (!isInsideDir(sessionDir, UPLOAD_TMP)) {
        return res.status(400).json({ error: 'Invalid upload session path.' });
      }
      fs.mkdirSync(sessionDir, { recursive: true });
      res.json({ ok: true, uploadId });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to initialize upload session.' });
    }
  });

  app.post(
    '/api/upload/chunk',
    express.raw({ type: 'application/octet-stream', limit: '8mb' }),
    (req: Request, res: Response) => {
      try {
        const uploadId = String(req.query.uploadId || '');
        const rawFileName = String(req.query.fileName || '');
        const chunkIndex = Number(req.query.chunkIndex ?? -1);
        if (!/^up_[0-9]+_[a-z0-9]+$/.test(uploadId)) {
          return res.status(400).json({ error: 'Invalid uploadId.' });
        }
        const safeName = path.basename(rawFileName).replace(/[^a-zA-Z0-9._-]/g, '_');
        const ext = path.extname(safeName).toLowerCase();
        if (!safeName || !ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
          return res.status(400).json({
            error: `Unsupported file type for "${safeName || 'file'}". Upload a .zip archive or .csv, .json, .md, or .txt dataset files.`,
          });
        }
        if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= MAX_CHUNKS_PER_FILE) {
          return res.status(400).json({ error: 'Invalid chunkIndex.' });
        }
        const sessionDir = path.resolve(UPLOAD_TMP, uploadId);
        if (!isInsideDir(sessionDir, UPLOAD_TMP) || !fs.existsSync(sessionDir)) {
          return res.status(404).json({ error: 'Upload session not found or expired.' });
        }
        const chunkBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (chunkBuf.length === 0) {
          return res.status(400).json({ error: 'Empty upload chunk received.' });
        }
        const partPath = path.resolve(sessionDir, `${safeName}.part_${String(chunkIndex).padStart(6, '0')}`);
        if (!isInsideDir(partPath, sessionDir)) {
          return res.status(400).json({ error: 'Invalid upload chunk path.' });
        }
        fs.writeFileSync(partPath, chunkBuf);
        return res.json({ ok: true, receivedBytes: chunkBuf.length, chunkIndex });
      } catch (err) {
        return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to store upload chunk.' });
      }
    }
  );

  const collectFilesRecursive = (dir: string): string[] => {
    const out: string[] = [];
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.name === '__MACOSX') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...collectFilesRecursive(full));
      else out.push(full);
    }
    return out;
  };

  const isPowerBiArtifactPath = (filePath: string): boolean => {
    const norm = filePath.replace(/\\/g, '/').toLowerCase();
    const base = path.basename(filePath).toLowerCase();
    if (norm.includes('/star_schema/') || norm.includes('/summary_tables/')) return true;
    return (
      base === 'factorders.csv' ||
      base === 'factrefunds.csv' ||
      base === 'factexperiment.csv' ||
      base === 'factprofitability.csv' ||
      base === 'factforecast.csv' ||
      base === 'dimdate.csv' ||
      base === 'dimcustomer.csv' ||
      base === 'dimstore.csv' ||
      base === 'dimcity.csv' ||
      base === 'dimrider.csv' ||
      base.startsWith('summary_') ||
      base === 'readme_build_pbix.md' ||
      base === 'ziptto_dax_measures.dax' ||
      base === 'zippto_dax_measures.dax' ||
      base === 'ziptto_data_dictionary.csv' ||
      base === 'zippto_data_dictionary.csv' ||
      base === 'ziptto_relationship_diagram.mmd' ||
      base === 'ziptto_dashboard_specs.md'
    );
  };

  const readCsvHeaderLine = (filePath: string): string[] => {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(16 * 1024);
    try {
      const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
      const text = buf.subarray(0, bytesRead).toString('utf8').replace(/^\uFEFF/, '');
      const firstLine = text.split(/\r?\n/)[0] || '';
      if (!firstLine.trim()) return [];
      const rows = parseCsv(firstLine, { relax_column_count: true, trim: true }) as string[][];
      return (rows[0] || []).map((h) => String(h).trim()).filter(Boolean);
    } finally {
      fs.closeSync(fd);
    }
  };

  const REQUIRED_FORMAT_SUMMARY =
    'Original 9-file Ziptto raw dataset ZIP containing: orders.csv, customers.csv, stores.csv, riders.csv, experiment_assignment.csv, cost_sheet.json, cost_rider_by_hour.csv, questions.md, and README.md.';

  interface StagedValidationResult {
    ok: boolean;
    format: 'raw_dataset' | 'powerbi_export' | 'invalid';
    requiredFormat: string;
    detectedFiles: string[];
    missingFiles: string[];
    presentCount: number;
    totalExpected: number;
    validationIssues: string[];
    error: string | null;
  }

  const validateStagedRawUpload = (stagingDir: string): StagedValidationResult => {
    const stagedFiles = collectFilesRecursive(stagingDir);
    if (stagedFiles.length === 0) {
      return {
        ok: false,
        format: 'invalid',
        requiredFormat: REQUIRED_FORMAT_SUMMARY,
        detectedFiles: [],
        missingFiles: [...EXPECTED_RAW_FILES],
        presentCount: 0,
        totalExpected: EXPECTED_RAW_FILES.length,
        validationIssues: ['No readable .csv, .json, .md, or .txt files were found in the uploaded archive.'],
        error: `The uploaded archive contained no readable dataset files. Your existing data was preserved. Required format: ${REQUIRED_FORMAT_SUMMARY}`,
      };
    }

    const detectedFiles = Array.from(new Set(stagedFiles.map((f) => path.basename(f)))).sort();
    const rawCandidateFiles = stagedFiles.filter((f) => !isPowerBiArtifactPath(f));
    const powerBiArtifactFiles = stagedFiles.filter((f) => isPowerBiArtifactPath(f));

    const matchExpected = (expected: string): string | null => {
      const lower = expected.toLowerCase();
      const exact = rawCandidateFiles.find((f) => path.basename(f).toLowerCase() === lower);
      if (exact) return exact;
      if (lower === 'orders.csv' || lower === 'readme.md' || lower === 'questions.md') {
        return null;
      }
      const baseNoExt = lower.replace(/\.[^.]+$/, '');
      const expectedExt = path.extname(lower);
      return (
        rawCandidateFiles.find((f) => {
          const b = path.basename(f).toLowerCase();
          return path.extname(b) === expectedExt && b.replace(/\.[^.]+$/, '').includes(baseNoExt);
        }) ?? null
      );
    };

    const matchedMap = new Map<string, string | null>();
    const missingFiles: string[] = [];
    for (const expected of EXPECTED_RAW_FILES) {
      const found = matchExpected(expected);
      matchedMap.set(expected, found);
      if (!found) missingFiles.push(expected);
    }
    const presentCount = EXPECTED_RAW_FILES.length - missingFiles.length;
    const rawOrdersPath = matchedMap.get('orders.csv') ?? null;

    if (!rawOrdersPath && powerBiArtifactFiles.length > 0) {
      const samplePbi = Array.from(new Set(powerBiArtifactFiles.map((f) => path.basename(f)))).slice(0, 6).join(', ');
      return {
        ok: false,
        format: 'powerbi_export',
        requiredFormat: REQUIRED_FORMAT_SUMMARY,
        detectedFiles: detectedFiles.slice(0, 25),
        missingFiles,
        presentCount,
        totalExpected: EXPECTED_RAW_FILES.length,
        validationIssues: [
          `Detected exported Power BI package files (${samplePbi}).`,
          `Exported star-schema/summary files (FactOrders.csv, FactRefunds.csv, Dim*.csv, Summary_*.csv) are outputs of this app and cannot be uploaded as raw source data.`,
        ],
        error:
          `This file is the exported Power BI Data Package (${samplePbi}), not the raw Ziptto dataset. Your existing data was preserved. Missing expected raw files (${missingFiles.length}/${EXPECTED_RAW_FILES.length}): ${missingFiles.join(', ')}. Required format: ${REQUIRED_FORMAT_SUMMARY}`,
      };
    }

    if (!rawOrdersPath) {
      return {
        ok: false,
        format: 'invalid',
        requiredFormat: REQUIRED_FORMAT_SUMMARY,
        detectedFiles: detectedFiles.slice(0, 25),
        missingFiles,
        presentCount,
        totalExpected: EXPECTED_RAW_FILES.length,
        validationIssues: [`Required source file "orders.csv" is missing.`],
        error:
          `Required raw file orders.csv was not found in the upload. Your existing data was preserved. Detected files: ${detectedFiles.slice(0, 10).join(', ')}. Missing expected files (${missingFiles.length}/${EXPECTED_RAW_FILES.length}): ${missingFiles.join(', ')}.`,
      };
    }

    // Validate orders.csv schema headers to catch renamed FactOrders.csv or unrelated CSVs before touching RAW_DIR
    const validationIssues: string[] = [];
    let orderHeaders: string[] = [];
    try {
      orderHeaders = readCsvHeaderLine(rawOrdersPath);
    } catch {
      validationIssues.push('orders.csv header row could not be parsed as valid CSV.');
    }
    const lowerHeaders = new Set(orderHeaders.map((h) => h.toLowerCase()));
    const looksLikeRenamedFactOrders =
      lowerHeaders.has('date_key') &&
      lowerHeaders.has('city_key') &&
      lowerHeaders.has('was_utc_converted') &&
      !lowerHeaders.has('created_at') &&
      !lowerHeaders.has('order_timestamp') &&
      !lowerHeaders.has('order_ts') &&
      !lowerHeaders.has('placed_at');

    if (looksLikeRenamedFactOrders) {
      return {
        ok: false,
        format: 'powerbi_export',
        requiredFormat: REQUIRED_FORMAT_SUMMARY,
        detectedFiles: detectedFiles.slice(0, 25),
        missingFiles: Array.from(new Set(['orders.csv (original raw format)', ...missingFiles])),
        presentCount: Math.max(0, presentCount - 1),
        totalExpected: EXPECTED_RAW_FILES.length,
        validationIssues: [
          'orders.csv contains star-schema FactOrders columns (date_key, city_key, was_utc_converted) instead of raw timestamp/status columns.',
        ],
        error:
          'The file named orders.csv matches the exported Power BI FactOrders.csv schema, not the original raw orders.csv. Your existing data was preserved. Please upload your original 9-file raw Ziptto dataset ZIP.',
      };
    }

    const hasAnyCol = (candidates: string[]) =>
      candidates.some((c) => orderHeaders.some((h) => h.toLowerCase() === c || h.toLowerCase().includes(c)));
    const requiredColumnChecks: [string, boolean][] = [
      ['order_id', hasAnyCol(['order_id', 'txn_id', 'id'])],
      ['customer_id', hasAnyCol(['customer_id', 'user_id', 'cust_id'])],
      ['timestamp', hasAnyCol(['order_timestamp', 'order_ts', 'placed_at', 'created_at', 'order_time', 'timestamp', 'order_date'])],
      ['gmv/amount', hasAnyCol(['gmv', 'order_value', 'gross_amount', 'subtotal', 'amount', 'total_amount', 'item_value'])],
    ];
    const missingOrderCols = requiredColumnChecks.filter(([, ok]) => !ok).map(([name]) => name);
    if (missingOrderCols.length > 0) {
      validationIssues.push(`orders.csv is missing required columns: ${missingOrderCols.join(', ')}.`);
    }

    // Validate cost_sheet.json parses cleanly as JSON if present
    const costSheetPath = matchedMap.get('cost_sheet.json') ?? null;
    if (costSheetPath) {
      try {
        const parsed = JSON.parse(fs.readFileSync(costSheetPath, 'utf8'));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          validationIssues.push('cost_sheet.json must be a valid JSON object.');
        }
      } catch {
        validationIssues.push('cost_sheet.json is not valid JSON.');
      }
    }

    if (validationIssues.length > 0) {
      return {
        ok: false,
        format: 'invalid',
        requiredFormat: REQUIRED_FORMAT_SUMMARY,
        detectedFiles: detectedFiles.slice(0, 25),
        missingFiles,
        presentCount,
        totalExpected: EXPECTED_RAW_FILES.length,
        validationIssues,
        error: `Dataset validation failed: ${validationIssues.join(' ')} Your existing data was preserved.`,
      };
    }

    return {
      ok: true,
      format: 'raw_dataset',
      requiredFormat: REQUIRED_FORMAT_SUMMARY,
      detectedFiles,
      missingFiles,
      presentCount,
      totalExpected: EXPECTED_RAW_FILES.length,
      validationIssues: [],
      error: null,
    };
  };

  app.post('/api/upload/complete', async (req: Request, res: Response) => {
    const uploadId = String(req.body?.uploadId || '');
    const fileList = Array.isArray(req.body?.files) ? (req.body.files as { fileName: string; totalChunks: number }[]) : [];
    if (!/^up_[0-9]+_[a-z0-9]+$/.test(uploadId) || fileList.length === 0) {
      return res.status(400).json({ error: 'Invalid upload completion payload.' });
    }
    const sessionDir = path.resolve(UPLOAD_TMP, uploadId);
    const stagingDir = path.resolve(UPLOAD_TMP, `${uploadId}_stage`);
    if (!isInsideDir(sessionDir, UPLOAD_TMP) || !isInsideDir(stagingDir, UPLOAD_TMP) || !fs.existsSync(sessionDir)) {
      return res.status(404).json({ error: 'Upload session not found or expired.' });
    }

    const cleanupSession = () => {
      for (const d of [sessionDir, stagingDir]) {
        try {
          if (fs.existsSync(d)) fs.rmSync(d, { recursive: true, force: true });
        } catch {
          // ignore cleanup failure
        }
      }
    };

    try {
      fs.mkdirSync(stagingDir, { recursive: true });
      const uploadedNames: string[] = [];
      let sourceLabel = '';

      for (const entry of fileList) {
        const safeName = path.basename(String(entry.fileName || '')).replace(/[^a-zA-Z0-9._-]/g, '_');
        const ext = path.extname(safeName).toLowerCase();
        const totalChunks = Number(entry.totalChunks || 0);
        if (!safeName || !ALLOWED_UPLOAD_EXTENSIONS.has(ext) || !Number.isInteger(totalChunks) || totalChunks < 1 || totalChunks > MAX_CHUNKS_PER_FILE) {
          throw new Error(`Invalid file metadata for ${String(entry.fileName || 'file')}.`);
        }
        const assembledPath = path.resolve(sessionDir, safeName);
        if (!isInsideDir(assembledPath, sessionDir)) {
          throw new Error(`Invalid upload path for ${safeName}.`);
        }
        const ws = fs.createWriteStream(assembledPath);
        await new Promise<void>((resolve, reject) => {
          ws.on('error', reject);
          ws.on('finish', resolve);
          for (let i = 0; i < totalChunks; i++) {
            const partPath = path.resolve(sessionDir, `${safeName}.part_${String(i).padStart(6, '0')}`);
            if (!isInsideDir(partPath, sessionDir) || !fs.existsSync(partPath)) {
              ws.destroy();
              return reject(new Error(`Missing chunk ${i + 1}/${totalChunks} for ${safeName}. Please retry upload.`));
            }
            const data = fs.readFileSync(partPath);
            ws.write(data);
            fs.unlinkSync(partPath);
          }
          ws.end();
        });

        if (ext === '.zip') {
          sourceLabel = safeName;
          const fd = fs.openSync(assembledPath, 'r');
          const magic = Buffer.alloc(4);
          try {
            fs.readSync(fd, magic, 0, 4, 0);
          } finally {
            fs.closeSync(fd);
          }
          if (magic[0] !== 0x50 || magic[1] !== 0x4b) {
            throw new Error(`File "${safeName}" is not a valid ZIP archive (missing PK header).`);
          }
          const extracted = safeExtractZip(assembledPath, stagingDir);
          if (extracted.length === 0) {
            throw new Error(`ZIP archive "${safeName}" contained no readable dataset files.`);
          }
          uploadedNames.push(...extracted);
          fs.unlinkSync(assembledPath);
        } else {
          if (!ALLOWED_EXTRACTED_EXTENSIONS.has(ext)) {
            throw new Error(`Unsupported file type "${safeName}".`);
          }
          const dest = path.resolve(stagingDir, safeName);
          if (!isInsideDir(dest, stagingDir)) {
            throw new Error(`Invalid destination path for "${safeName}".`);
          }
          fs.copyFileSync(assembledPath, dest);
          fs.unlinkSync(assembledPath);
          uploadedNames.push(safeName);
        }
      }

      const check = validateStagedRawUpload(stagingDir);
      if (!check.ok) {
        cleanupSession();
        return res.status(422).json({
          status: 'error',
          format: check.format,
          requiredFormat: check.requiredFormat,
          detectedFiles: check.detectedFiles,
          missingFiles: check.missingFiles,
          presentCount: check.presentCount,
          totalExpected: check.totalExpected,
          validationIssues: check.validationIssues,
          error: check.error,
        });
      }

      if (!sourceLabel) {
        sourceLabel = `${uploadedNames.length} uploaded file${uploadedNames.length === 1 ? '' : 's'}`;
      }

      // Clean up chunk session dir now that all files are unpacked in stagingDir, then validate+ingest before atomic swap
      safeRmSync(sessionDir);
      lastUploadState = 'processing';
      lastUploadError = null;
      currentProgressMsg = `Validated ${check.presentCount}/9 expected raw files. Processing staged copy before replacing active data...`;
      if (!currentDataset) {
        currentStatus = 'processing';
        currentError = null;
      }
      void runStagedIngestionAndSwap(stagingDir, sourceLabel, stagingDir);

      return res.status(202).json({
        ok: true,
        status: 'processing',
        uploadState: 'processing',
        format: check.format,
        sourceLabel,
        extractedFiles: uploadedNames.length,
        filesPresent: check.presentCount,
        totalExpected: check.totalExpected,
        missingFiles: check.missingFiles,
        progress: currentProgressMsg,
      });
    } catch (err) {
      cleanupSession();
      const msg = err instanceof Error ? err.message : String(err);
      if (!currentDataset) {
        currentStatus = 'error';
        currentError = msg;
        currentProgressMsg = null;
      }
      return res.status(422).json({ status: 'error', error: msg });
    }
  });

  // --- Dataset Discovery, Local Recovery & Env-Configured Download ---
  const PROJECT_SEARCH_DIRS = ['data/raw', 'data/uploads', 'uploads', 'data/backups', 'datasets'];

  const inspectProjectDatasetLocations = () => {
    const projectRoot = path.resolve(process.cwd());
    const searchedLocations: string[] = [];
    const foundZips: { relPath: string; absPath: string }[] = [];
    let powerBiDetectedInRaw: string[] = [];
    let rawFilesInRawDir: string[] = [];

    for (const rel of PROJECT_SEARCH_DIRS) {
      const abs = path.resolve(projectRoot, rel);
      if (!isInsideDir(abs, projectRoot) || !fs.existsSync(abs)) {
        searchedLocations.push(`${rel} (not present)`);
        continue;
      }
      const files = collectFilesRecursive(abs);
      searchedLocations.push(`${rel} (${files.length} file${files.length === 1 ? '' : 's'})`);
      if (rel === 'data/raw') {
        powerBiDetectedInRaw = files.filter((f) => isPowerBiArtifactPath(f)).map((f) => path.basename(f));
        rawFilesInRawDir = files
          .filter((f) => !isPowerBiArtifactPath(f))
          .map((f) => path.basename(f));
      }
      for (const f of files) {
        if (path.extname(f).toLowerCase() === '.zip') {
          foundZips.push({ relPath: path.relative(projectRoot, f).replace(/\\/g, '/'), absPath: f });
        }
      }
    }

    // Check if data/raw itself already passes raw validation
    const rawCheck = validateStagedRawUpload(RAW_DIR);
    let candidate: { type: 'directory' | 'zip'; relPath: string; absPath: string } | null = null;
    if (rawCheck.ok) {
      candidate = { type: 'directory', relPath: 'data/raw', absPath: RAW_DIR };
    } else {
      for (const z of foundZips) {
        const probeDir = path.resolve(UPLOAD_TMP, `probe_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
        try {
          if (!isValidZipMagic(z.absPath)) continue;
          fs.mkdirSync(probeDir, { recursive: true });
          safeExtractZip(z.absPath, probeDir);
          const check = validateStagedRawUpload(probeDir);
          if (check.ok) {
            candidate = { type: 'zip', relPath: z.relPath, absPath: z.absPath };
            break;
          }
        } catch {
          // skip unreadable or invalid candidate zip
        } finally {
          if (fs.existsSync(probeDir)) fs.rmSync(probeDir, { recursive: true, force: true });
        }
      }
    }

    const configuredUrlRaw = (process.env.ORIGINAL_DATASET_URL || '').trim();
    const downloadUrlConfigured = configuredUrlRaw.length > 0;

    return {
      rawDatasetFound: Boolean(candidate),
      sourceType: candidate?.type ?? null,
      discoveredPath: candidate?.relPath ?? null,
      candidateAbsPath: candidate?.absPath ?? null,
      searchedLocations,
      zipArchivesFound: foundZips.map((z) => z.relPath),
      detectedPowerBiFiles: Array.from(new Set(powerBiDetectedInRaw)).sort(),
      detectedRawFilesInStorage: Array.from(new Set(rawFilesInRawDir)).sort(),
      missingRawFiles: rawCheck.missingFiles,
      totalExpected: EXPECTED_RAW_FILES.length,
      downloadUrlConfigured,
      message: candidate
        ? `Original raw dataset found at "${candidate.relPath}" and ready to load.`
        : powerBiDetectedInRaw.length > 0
        ? `Original 9-file raw dataset was not found in project folders. data/raw/ currently contains the exported Power BI Data Package (${Array.from(new Set(powerBiDetectedInRaw)).slice(0, 5).join(', ')}${powerBiDetectedInRaw.length > 5 ? ', ...' : ''}). Upload your original 9-file raw dataset ZIP from your computer.`
        : 'Original 9-file raw dataset was not found in project folders. Upload your original 9-file raw dataset ZIP from your computer.',
    };
  };

  app.get('/api/dataset/discover', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const result = inspectProjectDatasetLocations();
    const { candidateAbsPath: _omit, ...publicResult } = result;
    return res.json(publicResult);
  });

  app.post('/api/dataset/recover', async (_req: Request, res: Response) => {
    const result = inspectProjectDatasetLocations();
    if (!result.rawDatasetFound || !result.candidateAbsPath || !result.discoveredPath) {
      const { candidateAbsPath: _omit, ...publicResult } = result;
      return res.status(404).json({
        ok: false,
        ...publicResult,
        error: result.message,
      });
    }

    const stagingDir = path.resolve(UPLOAD_TMP, `recover_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
    const cleanup = () => {
      try {
        if (fs.existsSync(stagingDir)) fs.rmSync(stagingDir, { recursive: true, force: true });
      } catch {
        // ignore cleanup error
      }
    };

    try {
      if (result.sourceType === 'zip') {
        fs.mkdirSync(stagingDir, { recursive: true });
        safeExtractZip(result.candidateAbsPath, stagingDir);
        const check = validateStagedRawUpload(stagingDir);
        if (!check.ok) {
          cleanup();
          return res.status(422).json({ ok: false, error: check.error, missingFiles: check.missingFiles });
        }
        const sourceLabel = result.discoveredPath;
        lastUploadState = 'processing';
        lastUploadError = null;
        currentProgressMsg = `Recovered archive ${sourceLabel}. Processing staged copy before atomic swap...`;
        if (!currentDataset) {
          currentStatus = 'processing';
          currentError = null;
        }
        void runStagedIngestionAndSwap(stagingDir, sourceLabel, stagingDir);

        return res.status(202).json({
          ok: true,
          status: 'processing',
          uploadState: 'processing',
          sourceLabel,
          discoveredPath: result.discoveredPath,
          progress: currentProgressMsg,
        });
      }

      const sourceLabel = result.discoveredPath;
      currentStatus = 'processing';
      currentError = null;
      lastUploadState = 'processing';
      lastUploadError = null;
      currentProgressMsg = `Recovered raw dataset from ${sourceLabel}. Starting streaming ingestion...`;
      void runIngestion(sourceLabel);

      return res.status(202).json({
        ok: true,
        status: 'processing',
        uploadState: 'processing',
        sourceLabel,
        discoveredPath: result.discoveredPath,
        progress: currentProgressMsg,
      });
    } catch (err) {
      cleanup();
      return res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to recover dataset.',
      });
    }
  });

  app.post('/api/dataset/download-original', async (_req: Request, res: Response) => {
    const rawUrl = (process.env.ORIGINAL_DATASET_URL || '').trim();
    if (!rawUrl) {
      return res.status(501).json({
        ok: false,
        downloadUrlConfigured: false,
        error:
          'No original dataset download URL is configured in this project (no URL exists in project docs or environment). Please upload your original 9-file raw Ziptto dataset ZIP manually, or set ORIGINAL_DATASET_URL in server secrets.',
      });
    }

    const stagingDir = path.resolve(UPLOAD_TMP, `dl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
    const zipPath = path.resolve(stagingDir, 'original_dataset.zip');
    const extractDir = path.resolve(stagingDir, 'extracted');
    const cleanup = () => {
      try {
        if (fs.existsSync(stagingDir)) fs.rmSync(stagingDir, { recursive: true, force: true });
      } catch {
        // ignore cleanup error
      }
    };

    try {
      const safeUrl = validateSafeExternalDatasetUrl(rawUrl);
      fs.mkdirSync(extractDir, { recursive: true });

      const upstream = await fetch(safeUrl.toString(), { redirect: 'follow' });
      if (!upstream.ok) {
        throw new Error(`Dataset download failed with HTTP ${upstream.status}.`);
      }
      // Re-validate final URL after any redirects to prevent SSRF via redirect
      if (upstream.url) {
        validateSafeExternalDatasetUrl(upstream.url);
      }
      const arrBuf = await upstream.arrayBuffer();
      const buf = Buffer.from(arrBuf);
      if (buf.length === 0) {
        throw new Error('Downloaded file was empty (0 bytes).');
      }
      if (buf.length > 250 * 1024 * 1024) {
        throw new Error('Downloaded file exceeds the 250 MB safety limit.');
      }
      fs.writeFileSync(zipPath, buf);
      if (!isValidZipMagic(zipPath)) {
        throw new Error('Downloaded file is not a valid ZIP archive (missing PK header).');
      }
      const extracted = safeExtractZip(zipPath, extractDir);
      const check = validateStagedRawUpload(extractDir);
      if (!check.ok) {
        cleanup();
        return res.status(422).json({
          ok: false,
          status: 'error',
          format: check.format,
          missingFiles: check.missingFiles,
          detectedFiles: check.detectedFiles,
          error: check.error,
        });
      }

      const sourceLabel = `Downloaded archive (${extracted.length} files)`;
      lastUploadState = 'processing';
      lastUploadError = null;
      currentProgressMsg = `Downloaded & validated ${check.presentCount}/9 expected raw files. Processing staged copy before atomic swap...`;
      if (!currentDataset) {
        currentStatus = 'processing';
        currentError = null;
      }
      void runStagedIngestionAndSwap(extractDir, sourceLabel, stagingDir);

      return res.status(202).json({
        ok: true,
        status: 'processing',
        uploadState: 'processing',
        sourceLabel,
        filesPresent: check.presentCount,
        totalExpected: check.totalExpected,
        progress: currentProgressMsg,
      });
    } catch (err) {
      cleanup();
      return res.status(422).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to download original dataset.',
      });
    }
  });

  app.get('/api/snapshot', (req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.json(buildEmptySnapshot(currentStatus === 'ready' ? 'empty' : currentStatus, currentError, currentProgressMsg));
    }
    const filters = parseFilters(req.query);
    return res.json(computeAnalyticsSnapshot(currentDataset, filters));
  });

  app.get('/api/explorer', (req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.json({ total: 0, page: 1, pageSize: 25, rows: [] });
    }
    const filters = parseFilters(req.query);
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const page = Number(req.query.page || 1);
    const pageSize = Number(req.query.pageSize || 25);
    return res.json(queryExplorer(currentDataset, filters, search, page, pageSize));
  });

  app.post('/api/upload', upload.array('files', 20), async (req: Request, res: Response) => {
    const files = (req.files as Express.Multer.File[]) || [];
    if (files.length === 0) {
      return res.status(400).json({ error: 'No files uploaded. Please attach a ZIP archive or dataset CSV/JSON/MD files.' });
    }

    const stagingDir = path.join(UPLOAD_TMP, `legacy_stage_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
    const cleanupStage = () => {
      try {
        if (fs.existsSync(stagingDir)) fs.rmSync(stagingDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    };

    try {
      fs.mkdirSync(stagingDir, { recursive: true });
      const uploadedNames: string[] = [];
      let sourceLabel = '';

      for (const file of files) {
        const ext = path.extname(file.originalname).toLowerCase();
        if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
          fs.unlinkSync(file.path);
          throw new Error(`Unsupported file type "${file.originalname}". Upload a .zip archive or .csv, .json, .md, or .txt dataset files.`);
        }
        if (ext === '.zip') {
          sourceLabel = file.originalname;
          const fd = fs.openSync(file.path, 'r');
          const magic = Buffer.alloc(4);
          try {
            fs.readSync(fd, magic, 0, 4, 0);
          } finally {
            fs.closeSync(fd);
          }
          if (magic[0] !== 0x50 || magic[1] !== 0x4b) {
            fs.unlinkSync(file.path);
            throw new Error(`File "${file.originalname}" is not a valid ZIP archive (missing PK header).`);
          }
          const extracted = safeExtractZip(file.path, stagingDir);
          uploadedNames.push(...extracted);
          fs.unlinkSync(file.path);
        } else {
          const safeBase = path.basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_');
          const dest = path.resolve(stagingDir, safeBase);
          if (!isInsideDir(dest, stagingDir)) {
            fs.unlinkSync(file.path);
            throw new Error(`Invalid destination path for "${safeBase}".`);
          }
          fs.copyFileSync(file.path, dest);
          fs.unlinkSync(file.path);
          uploadedNames.push(safeBase);
        }
      }

      const check = validateStagedRawUpload(stagingDir);
      if (!check.ok) {
        cleanupStage();
        return res.status(422).json({
          status: 'error',
          format: check.format,
          requiredFormat: check.requiredFormat,
          detectedFiles: check.detectedFiles,
          missingFiles: check.missingFiles,
          presentCount: check.presentCount,
          totalExpected: check.totalExpected,
          validationIssues: check.validationIssues,
          error: check.error,
        });
      }

      if (!sourceLabel) {
        sourceLabel = `${uploadedNames.length} uploaded file${uploadedNames.length === 1 ? '' : 's'}`;
      }

      if (req.query.async === '1') {
        lastUploadState = 'processing';
        lastUploadError = null;
        currentProgressMsg = `Validated ${check.presentCount}/9 expected raw files. Processing staged copy before atomic swap...`;
        if (!currentDataset) {
          currentStatus = 'processing';
          currentError = null;
        }
        void runStagedIngestionAndSwap(stagingDir, sourceLabel, stagingDir);
        return res.status(202).json({
          ok: true,
          status: 'processing',
          uploadState: 'processing',
          format: check.format,
          sourceLabel,
          extractedFiles: uploadedNames.length,
          filesPresent: check.presentCount,
          totalExpected: check.totalExpected,
          missingFiles: check.missingFiles,
          progress: currentProgressMsg,
        });
      }

      const swapped = await runStagedIngestionAndSwap(stagingDir, sourceLabel, stagingDir);
      if (!swapped || !currentDataset) {
        return res.status(422).json({
          status: 'error',
          rolledBack: true,
          error: lastUploadError || currentError || 'Failed to process uploaded dataset. Previous dataset preserved.',
        });
      }

      return res.json(computeAnalyticsSnapshot(currentDataset, {}));
    } catch (err) {
      cleanupStage();
      for (const f of files) {
        if (fs.existsSync(f.path)) fs.unlinkSync(f.path);
      }
      const msg = err instanceof Error ? err.message : String(err);
      if (!currentDataset) {
        currentStatus = 'error';
        currentError = msg;
      }
      return res.status(422).json({ status: 'error', error: msg });
    }
  });

  app.post('/api/reset', (_req: Request, res: Response) => {
    clearDirectory(RAW_DIR);
    clearDirectory(PROCESSED_DIR);
    currentDataset = null;
    cachedIndependentAudit = null;
    currentStatus = 'empty';
    currentError = null;
    currentProgressMsg = null;
    res.json(buildEmptySnapshot('empty'));
  });

  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const history = Array.isArray(req.body?.history) ? req.body.history : [];
    const filters = req.body?.filters && typeof req.body.filters === 'object' ? (req.body.filters as DashboardFilters) : {};

    if (!question) {
      return res.status(400).json({ error: 'Please enter a question for Ask Ziptto AI.' });
    }
    if (question.length > 1500) {
      return res.status(400).json({ error: 'Question is too long (maximum 1,500 characters).' });
    }

    try {
      const snapshot =
        currentStatus === 'ready' && currentDataset
          ? computeAnalyticsSnapshot(currentDataset, filters)
          : buildEmptySnapshot(currentStatus === 'ready' ? 'empty' : currentStatus, currentError);

      const safeHistory = history
        .filter((h: unknown): h is { role: 'user' | 'assistant'; text: string } =>
          Boolean(
            h &&
              typeof h === 'object' &&
              ((h as { role?: unknown }).role === 'user' || (h as { role?: unknown }).role === 'assistant') &&
              typeof (h as { text?: unknown }).text === 'string'
          )
        )
        .slice(-8);

      const result = await askZipttoAi(question, safeHistory, snapshot);
      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Gemini API.';
      return res.status(502).json({ error: msg });
    }
  });

  app.get('/api/export/cleaned-csv', (_req: Request, res: Response) => {
    if (!currentDataset || !currentDataset.cleanedCsvPath || !fs.existsSync(currentDataset.cleanedCsvPath)) {
      return res.status(404).json({ error: 'No cleaned dataset available. Please upload the dataset first.' });
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_cleaned_orders.csv"');
    fs.createReadStream(currentDataset.cleanedCsvPath).pipe(res);
  });

  app.get('/api/export/sql', (_req: Request, res: Response) => {
    const snap =
      currentStatus === 'ready' && currentDataset
        ? computeAnalyticsSnapshot(currentDataset, {})
        : buildEmptySnapshot(currentStatus === 'ready' ? 'empty' : currentStatus);
    const sqlText = buildSqlExportBundle(snap);
    res.setHeader('Content-Type', 'application/sql; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_12_business_questions.sql"');
    res.send(sqlText);
  });

  app.get('/api/export/sql-report-md', (_req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to export the SQL validation report.' });
    }
    const snap = computeAnalyticsSnapshot(currentDataset, {});
    const md = buildSqlValidationMarkdownReport(snap);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_sql_validation_report.md"');
    res.send(md);
  });

  app.get('/api/export/sql-results-csv', (_req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to export SQL results CSV.' });
    }
    const snap = computeAnalyticsSnapshot(currentDataset, {});
    const csv = buildSqlResultsCsv(snap);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_sql_validation_results.csv"');
    res.send(csv);
  });

  app.get('/api/export/sql-results-json', (_req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to export SQL results JSON.' });
    }
    const snap = computeAnalyticsSnapshot(currentDataset, {});
    const payload = {
      generatedAt: new Date().toISOString(),
      sourceLabel: snap.datasetMeta.sourceLabel,
      summary: {
        totalQuestions: snap.sqlQuestions.length,
        fixedAndVerified: snap.sqlQuestions.filter((q) => q.validationStatus === 'fixed').length,
        verified: snap.sqlQuestions.filter((q) => q.validationStatus === 'verified').length,
        unresolved: snap.sqlQuestions.filter((q) => q.validationStatus === 'unresolved').length,
      },
      sqlQuestions: snap.sqlQuestions,
    };
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_sql_validation_results.json"');
    res.send(JSON.stringify(payload, null, 2));
  });

  app.get('/api/export/data-quality-md', (_req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to export the data-quality report.' });
    }
    const { report } = getIndependentAudit();
    const md = renderIndependentAuditMarkdown(report);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_data_quality_report.md"');
    res.send(md);
  });

  app.get('/api/export/data-quality-json', (_req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to export the data-quality audit JSON.' });
    }
    const snap = computeAnalyticsSnapshot(currentDataset, {});
    const { report } = getIndependentAudit();
    const payload = {
      generatedAt: report.generatedAt,
      sourceLabel: snap.datasetMeta.sourceLabel,
      independentAudit: report,
      appCleaningReport: snap.cleaningReport,
      validationChecks: snap.validationChecks,
    };
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_data_quality_report.json"');
    res.send(JSON.stringify(payload, null, 2));
  });

  app.get('/api/export/refunds-csv', (_req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to export refund transactions.' });
    }
    const { uniqueRefundRowsCsv } = getIndependentAudit();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_refund_transactions.csv"');
    res.send(uniqueRefundRowsCsv);
  });

  app.get('/api/export/unit-economics-xlsx', (req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to export the Unit Economics workbook.' });
    }
    const filters = parseFilters(req.query);
    const snap = computeAnalyticsSnapshot(currentDataset, filters);
    const ue = snap.unitEconomics;
    if (!ue) {
      return res.status(404).json({ error: 'Unit economics report unavailable.' });
    }
    const wb = XLSX.utils.book_new();

    const makePnlRows = (label: string, p: typeof ue.night) => ({
      Segment: label,
      Orders: p.orders,
      Gross_GMV_INR: p.grossGmv,
      Discounts_INR: p.discounts,
      Delivery_Fees_INR: p.deliveryFees,
      Refunds_GMV_INR: p.refundsGmv,
      Net_GMV_INR: p.netGmv,
      Goods_GM_Literal_INR: p.goodsGrossMarginLiteral,
      Goods_GM_Refund_Adj_INR: p.goodsGrossMarginAdj,
      Refund_Margin_Impact_INR: p.refundMarginImpact,
      Net_Revenue_Refund_Adj_INR: p.netRevenueAdj,
      Net_Revenue_Literal_INR: p.netRevenueLiteral,
      Net_Revenue_Full_Refund_Hyp_INR: p.netRevenueFullRefundHypothetical,
      Rider_Cost_INR: p.riderCost,
      Rider_Cost_Per_Order_INR: p.riderCostPerOrder,
      Packaging_Cost_INR: p.packagingCost,
      Total_Variable_Cost_INR: p.totalVariableCost,
      Fixed_Store_Overhead_INR: p.totalFixedCost,
      Total_Operating_Cost_INR: p.totalOperatingCost,
      CM_Before_Store_Adj_INR: p.cmBeforeStoreAdj,
      CM_Before_Store_Per_Order_Adj_INR: p.cmBeforeStorePerOrderAdj,
      CM_Refund_Adj_INR: p.contributionMarginAdj,
      CM_Per_Order_Refund_Adj_INR: p.cmPerOrderAdj,
      CM_Literal_INR: p.contributionMarginLiteral,
      CM_Per_Order_Literal_INR: p.cmPerOrderLiteral,
      AOV_Gross_INR: p.aovGross,
      Avg_Discount_INR: p.avgDiscountPerOrder,
      Avg_Delivery_Fee_INR: p.avgDeliveryFeePerOrder,
      Refund_Rate_Pct: p.refundRatePct,
      Orders_Per_Store_Night: p.ordersPerStoreNight ?? '',
    });

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        makePnlRows('Night (00:00–04:00 IST)', ue.night),
        makePnlRows('Day (04:00–24:00 IST)', ue.day),
        makePnlRows('Combined Total', ue.combined),
      ]),
      'Executive P&L'
    );

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        ue.cities.map((c) => ({
          Night_Profit_Rank: c.nightProfitRank,
          City: c.city,
          Night_Stores: c.nightStoresEnabled,
          Store_Nights: c.storeNights,
          Zero_Order_SN: c.zeroOrderStoreNights,
          Night_Orders: c.nightOrders,
          Orders_Per_SN: c.ordersPerStoreNight,
          BE_Orders_Per_SN_Adj: c.breakEvenOrdersPerSnAdj ?? '',
          Add_Orders_Needed_Per_SN: c.additionalOrdersNeededPerSnAdj ?? '',
          Night_Net_Rev_Adj: c.nightNetRevenueAdj,
          Night_Net_Rev_Literal: c.nightNetRevenueLiteral,
          Night_Rider_Cost: c.nightRiderCost,
          Night_Packaging_Cost: c.nightPackagingCost,
          Night_Fixed_Overhead: c.nightFixedOverhead,
          Night_Total_Op_Cost: c.nightTotalOpCost,
          Night_CM_Adj: c.nightCmAdj,
          Night_CM_Per_Ord_Adj: c.nightCmPerOrderAdj,
          Night_CM_Literal: c.nightCmLiteral,
          Night_CM_Per_Ord_Literal: c.nightCmPerOrderLiteral,
          Day_Orders: c.dayOrders,
          Day_Net_Rev_Adj: c.dayNetRevenueAdj,
          Day_Variable_Cost: c.dayVariableCost,
          Day_CM_Adj: c.dayCmAdj,
          Day_CM_Per_Ord_Adj: c.dayCmPerOrderAdj,
        }))
      ),
      'City Profitability'
    );

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        ue.stores.map((s) => ({
          Profit_Rank: s.profitRank,
          Store_ID: s.storeId,
          City: s.city,
          Store_Nights: s.storeNights,
          Active_Nights: s.activeNights,
          Zero_Order_Nights: s.zeroOrderNights,
          Utilization_Pct: s.utilizationPct,
          Night_Orders: s.nightOrders,
          Orders_Per_Night: s.ordersPerNight,
          BE_Orders_Per_Night_Adj: s.breakEvenOrdersPerNightAdj ?? '',
          Add_Orders_Needed: s.additionalOrdersNeededPerNightAdj ?? '',
          Net_Rev_Adj: s.nightNetRevenueAdj,
          Rider_Cost: s.nightRiderCost,
          Packaging_Cost: s.nightPackagingCost,
          Fixed_Overhead: s.nightFixedOverhead,
          Total_Op_Cost: s.nightTotalOpCost,
          Night_CM_Adj: s.nightCmAdj,
          Night_CM_Per_Ord_Adj: s.nightCmPerOrderAdj,
          Night_CM_Literal: s.nightCmLiteral,
          Night_CM_Per_Ord_Literal: s.nightCmPerOrderLiteral,
        }))
      ),
      'Store-Night Matrix'
    );

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(ue.breakEven.sensitivity),
      'Break-Even Sensitivity'
    );

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(ue.feeCohorts),
      'Delivery Fee Impact'
    );

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(snap.hourlyMetrics),
      'Rider Cost by Hour'
    );

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(ue.weekly),
      'Weekly Profitability'
    );

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        ...ue.validationChecks.map((v) => ({
          ID: v.id,
          Metric: v.metric,
          Formula: v.formula,
          App_Value: v.appValue,
          Reference: v.sqlReference,
          Difference: v.difference,
          Status: v.status.toUpperCase(),
          Notes: v.notes,
        })),
        ...ue.unresolvedIssues.map((u, idx) => ({
          ID: `LIM-${idx + 1}`,
          Metric: u.area,
          Formula: 'Limitation / Accounting Assumption',
          App_Value: u.issue,
          Reference: '',
          Difference: '',
          Status: u.severity.toUpperCase(),
          Notes: u.impact,
        })),
      ]),
      'Validation & Issues'
    );

    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_unit_economics_workbook.xlsx"');
    res.send(buffer);
  });

  app.get('/api/export/unit-economics-csv', (req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to export Unit Economics CSV.' });
    }
    const snap = computeAnalyticsSnapshot(currentDataset, parseFilters(req.query));
    if (!snap.unitEconomics) return res.status(404).json({ error: 'Unit economics report unavailable.' });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_unit_economics_results.csv"');
    res.send(buildUnitEconomicsCsv(snap.unitEconomics));
  });

  app.get('/api/export/unit-economics-json', (req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to export Unit Economics JSON.' });
    }
    const snap = computeAnalyticsSnapshot(currentDataset, parseFilters(req.query));
    if (!snap.unitEconomics) return res.status(404).json({ error: 'Unit economics report unavailable.' });
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_unit_economics_results.json"');
    res.send(
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          sourceLabel: snap.datasetMeta.sourceLabel,
          filtersApplied: snap.filtersApplied,
          unitEconomics: snap.unitEconomics,
          hourlyMetrics: snap.hourlyMetrics,
        },
        null,
        2
      )
    );
  });

  app.get('/api/export/unit-economics-sql', (req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to export Unit Economics SQL.' });
    }
    const snap = computeAnalyticsSnapshot(currentDataset, parseFilters(req.query));
    res.setHeader('Content-Type', 'application/sql; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_unit_economics_mysql8.sql"');
    res.send(buildUnitEconomicsSqlBundle(snap));
  });

  app.get('/api/export/unit-economics-md', (req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to export Unit Economics methodology report.' });
    }
    const snap = computeAnalyticsSnapshot(currentDataset, parseFilters(req.query));
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_unit_economics_methodology.md"');
    res.send(buildUnitEconomicsMarkdownReport(snap));
  });

  // --- A/B Experiment Analysis & Statistical Validation Exports ---
  app.get('/api/export/experiment-xlsx', (req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to export A/B experiment Excel workbook.' });
    }
    const snap = computeAnalyticsSnapshot(currentDataset, parseFilters(req.query));
    const r = snap.experimentReport;
    if (!r || !r.available) {
      return res.status(404).json({ error: 'Experiment assignment data unavailable.' });
    }
    const wb = XLSX.utils.book_new();
    const t = r.treatment;
    const c = r.control;
    const fi = r.financialImpact;

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        { Metric: 'Decision', Value: r.recommendations.decisionTitle },
        { Metric: 'Unit of Analysis', Value: r.unitOfAnalysis },
        { Metric: 'Observation Window', Value: `${r.dateFrom} to ${r.dateTo} (${r.weeksObserved} wks)` },
        { Metric: 'Growth Verdict', Value: r.recommendations.growthVerdict },
        { Metric: 'Financial Verdict', Value: r.recommendations.financialVerdict },
        { Metric: 'Summary', Value: r.recommendations.summary },
      ]),
      'Executive Verdict'
    );

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        { Check: 'Total assignment rows', Value: r.dataValidation.totalAssignmentRows },
        { Check: 'Unique assigned customers', Value: r.dataValidation.uniqueAssignedCustomers },
        { Check: 'Treatment (free_delivery)', Value: r.dataValidation.treatmentCount },
        { Check: 'Control', Value: r.dataValidation.controlCount },
        { Check: 'Duplicate customer rows', Value: r.dataValidation.duplicateCustomerRows },
        { Check: 'Multi-group conflicts', Value: r.dataValidation.multiGroupConflicts },
        { Check: 'Missing customer IDs', Value: r.dataValidation.missingCustomerIds },
        { Check: 'Missing group values', Value: r.dataValidation.missingGroupValues },
        { Check: 'Invalid group values', Value: r.dataValidation.invalidGroupValues },
        { Check: 'Assigned not in customers.csv', Value: r.dataValidation.assignedNotInCustomers },
        { Check: 'Customers not in assignment', Value: r.dataValidation.customersNotInAssignment },
        { Check: 'Unassigned post-launch orders', Value: r.dataValidation.unassignedDeliveredOrders },
        { Check: 'All integrity checks clean', Value: r.dataValidation.allChecksClean ? 'YES' : 'NO' },
      ]),
      'Data Validation'
    );

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        { Metric: 'Assigned Users', Treatment: t.assignedUsers, Control: c.assignedUsers, Diff: t.assignedUsers - c.assignedUsers },
        { Metric: 'Converting Users (>=1)', Treatment: t.convertingUsers, Control: c.convertingUsers, Diff: t.convertingUsers - c.convertingUsers },
        { Metric: 'Conversion Rate (%)', Treatment: t.conversionRatePct, Control: c.conversionRatePct, Diff: r.headline.conversionLiftPctPts },
        { Metric: 'Repeat Night Users (>=2)', Treatment: t.repeatNightUsers, Control: c.repeatNightUsers, Diff: t.repeatNightUsers - c.repeatNightUsers },
        { Metric: 'Repeat Rate Among Converters (%)', Treatment: t.repeatRateAmongConvertersPct, Control: c.repeatRateAmongConvertersPct, Diff: r.headline.repeatRateLiftPctPts },
        { Metric: 'Night Orders', Treatment: t.nightOrders, Control: c.nightOrders, Diff: t.nightOrders - c.nightOrders },
        { Metric: 'Night Orders / Assigned User', Treatment: t.nightOrdersPerUser, Control: c.nightOrdersPerUser, Diff: r.headline.absoluteLiftOpu },
        { Metric: 'Relative Lift (%)', Treatment: r.headline.relativeLiftPct, Control: 0, Diff: r.headline.relativeLiftPct },
        { Metric: 'Avg Orders / Converter', Treatment: t.avgOrdersPerConverter, Control: c.avgOrdersPerConverter, Diff: Number((t.avgOrdersPerConverter - c.avgOrdersPerConverter).toFixed(2)) },
        { Metric: 'Day Orders / User', Treatment: t.dayOrdersPerUser, Control: c.dayOrdersPerUser, Diff: Number((t.dayOrdersPerUser - c.dayOrdersPerUser).toFixed(4)) },
        { Metric: 'Night GMV (INR)', Treatment: t.nightGmv, Control: c.nightGmv, Diff: Number((t.nightGmv - c.nightGmv).toFixed(2)) },
        { Metric: 'GMV / Assigned User (INR)', Treatment: t.gmvPerAssignedUser, Control: c.gmvPerAssignedUser, Diff: r.headline.gmvPerUserDiff },
        { Metric: 'Night AOV (INR)', Treatment: t.nightAov, Control: c.nightAov, Diff: r.headline.aovDiff },
        { Metric: 'Discounts (INR)', Treatment: t.discounts, Control: c.discounts, Diff: Number((t.discounts - c.discounts).toFixed(2)) },
        { Metric: 'Delivery Fees Collected (INR)', Treatment: t.deliveryFeesCollected, Control: c.deliveryFeesCollected, Diff: Number((t.deliveryFeesCollected - c.deliveryFeesCollected).toFixed(2)) },
        { Metric: 'Refunds GMV (INR)', Treatment: t.refundsGmv, Control: c.refundsGmv, Diff: Number((t.refundsGmv - c.refundsGmv).toFixed(2)) },
        { Metric: 'Refund Rate (%)', Treatment: t.refundRatePct, Control: c.refundRatePct, Diff: r.headline.refundRateDiffPctPts },
        { Metric: 'Net Revenue Adj (INR)', Treatment: t.netRevenueAdj, Control: c.netRevenueAdj, Diff: Number((t.netRevenueAdj - c.netRevenueAdj).toFixed(2)) },
        { Metric: 'Net Revenue / User Adj (INR)', Treatment: t.netRevenuePerUserAdj, Control: c.netRevenuePerUserAdj, Diff: r.headline.nrPerUserDiff },
        { Metric: 'Rider Cost (INR)', Treatment: t.riderCost, Control: c.riderCost, Diff: Number((t.riderCost - c.riderCost).toFixed(2)) },
        { Metric: 'Packaging Cost (INR)', Treatment: t.packagingCost, Control: c.packagingCost, Diff: Number((t.packagingCost - c.packagingCost).toFixed(2)) },
        { Metric: 'Variable CM Adj (INR)', Treatment: t.contributionMarginAdj, Control: c.contributionMarginAdj, Diff: Number((t.contributionMarginAdj - c.contributionMarginAdj).toFixed(2)) },
        { Metric: 'Variable CM / User Adj (INR)', Treatment: t.cmPerAssignedUserAdj, Control: c.cmPerAssignedUserAdj, Diff: r.headline.cmPerUserDiffAdj },
        { Metric: 'Variable CM / Order Adj (INR)', Treatment: t.cmPerOrderAdj, Control: c.cmPerOrderAdj, Diff: Number((t.cmPerOrderAdj - c.cmPerOrderAdj).toFixed(2)) },
        { Metric: 'Variable CM / User Literal (INR)', Treatment: t.cmPerAssignedUserLiteral, Control: c.cmPerAssignedUserLiteral, Diff: r.headline.cmPerUserDiffLiteral },
      ]),
      'Core Metrics'
    );

    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.statisticalTests), 'Statistical Tests');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.randomizationChecks), 'Randomisation Balance');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.weekly), 'Weekly Trend');

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        { Line_Item: 'Normalized Arm Size (Treatment Users)', Amount: fi.normalizedArmSize },
        { Line_Item: 'Control Delivery Fee / Order (INR)', Amount: fi.controlFeePerOrder },
        { Line_Item: 'Expected Control Orders (Normalized)', Amount: fi.expectedControlOrdersNormalized },
        { Line_Item: 'Actual Treatment Orders', Amount: fi.actualTreatmentOrders },
        { Line_Item: 'Incremental Orders', Amount: fi.incrementalOrders },
        { Line_Item: 'Fees Waived — All Treatment Orders (INR)', Amount: fi.feesWaivedAllTreatmentOrders },
        { Line_Item: 'Baseline Fee Loss — Expected Orders (INR)', Amount: fi.feesWaivedBaselineOrdersOnly },
        { Line_Item: 'Control Fees Collected Actual (INR)', Amount: fi.controlFeesCollectedActual },
        { Line_Item: 'Incremental GMV (INR)', Amount: fi.incrementalGmv },
        { Line_Item: 'Incremental Goods Margin Net of Disc & Ref (INR)', Amount: fi.incrementalGoodsMarginNetOfDiscRef },
        { Line_Item: 'Incremental Net Revenue Adj (INR)', Amount: fi.incrementalNetRevenueAdj },
        { Line_Item: 'Incremental Rider Cost (INR)', Amount: fi.incrementalRiderCost },
        { Line_Item: 'Incremental Packaging Cost (INR)', Amount: fi.incrementalPackagingCost },
        { Line_Item: 'Incremental Refund GMV (INR)', Amount: fi.incrementalRefundGmv },
        { Line_Item: 'CM Gain From Incremental Orders Ex-Fee (INR)', Amount: fi.cmGainFromIncrementalOrdersExFee },
        { Line_Item: 'Net Incremental Variable CM Adj (INR)', Amount: fi.netIncrementalCmAdj },
        { Line_Item: 'Net Incremental Variable CM Literal (INR)', Amount: fi.netIncrementalCmLiteral },
        { Line_Item: 'Break-Even Incremental Orders Needed', Amount: fi.breakEvenIncrementalOrdersNeeded ?? '' },
        { Line_Item: 'Break-Even Lift Needed (%)', Amount: fi.breakEvenLiftPctNeeded ?? '' },
      ]),
      'Financial Impact'
    );

    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.cityBreakdown), 'City Breakdown');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.preLaunchSegments), 'Pre-Launch Segments');

    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_experiment_analysis.xlsx"');
    res.send(buffer);
  });

  app.get('/api/export/experiment-csv', (req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to export experiment CSV.' });
    }
    const snap = computeAnalyticsSnapshot(currentDataset, parseFilters(req.query));
    if (!snap.experimentReport || !snap.experimentReport.available) {
      return res.status(404).json({ error: 'Experiment assignment data unavailable.' });
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_experiment_summary.csv"');
    res.send(buildExperimentCsv(snap.experimentReport));
  });

  app.get('/api/export/experiment-json', (req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to export experiment JSON.' });
    }
    const snap = computeAnalyticsSnapshot(currentDataset, parseFilters(req.query));
    if (!snap.experimentReport || !snap.experimentReport.available) {
      return res.status(404).json({ error: 'Experiment assignment data unavailable.' });
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_experiment_report.json"');
    res.send(JSON.stringify(snap.experimentReport, null, 2));
  });

  app.get('/api/export/experiment-sql', (req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to export experiment SQL.' });
    }
    const snap = computeAnalyticsSnapshot(currentDataset, parseFilters(req.query));
    res.setHeader('Content-Type', 'text/sql; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_experiment_mysql8.sql"');
    res.send(buildExperimentSqlBundle(snap));
  });

  app.get('/api/export/experiment-md', (req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to export experiment methodology report.' });
    }
    const snap = computeAnalyticsSnapshot(currentDataset, parseFilters(req.query));
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_experiment_methodology.md"');
    res.send(buildExperimentMarkdownReport(snap));
  });

  // --- Forecasting & Business Scenario Analysis Exports ---
  app.get('/api/export/forecast-xlsx', (req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to export forecast Excel workbook.' });
    }
    const snap = computeAnalyticsSnapshot(currentDataset, parseFilters(req.query));
    const r = snap.forecastReport;
    if (!r || !r.available) {
      return res.status(404).json({ error: 'Forecast report data unavailable.' });
    }
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        { Field: 'Champion Model', Value: r.championModelName },
        { Field: 'Historical Window', Value: `${r.dateFrom} to ${r.dateTo} (${r.preLaunchWeeks} pre + ${r.postLaunchWeeks} post wks)` },
        { Field: 'Strategic Headline', Value: r.strategicRecommendation.headline },
        { Field: 'Can Growth Alone Fix Profitability?', Value: r.strategicRecommendation.growthAnswer },
        { Field: 'Winning Combination', Value: r.strategicRecommendation.winningCombination },
        { Field: 'Seasonality Audit', Value: r.seasonalityAudit.assessment },
      ]),
      'Executive Summary'
    );
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.historicalWeeks), 'Historical 16 Weeks');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.dailyNightSeries), 'Daily Night Orders');
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        r.modelComparison.map((m) => ({
          Model: m.modelName,
          Granularity: m.granularity,
          Train_Period: m.trainPeriod,
          Test_Period: m.testPeriod,
          MAE: m.mae,
          RMSE: m.rmse,
          MAPE_Pct: m.mapePct,
          Champion: m.isChampion ? 'YES' : 'NO',
          Note: m.note,
        }))
      ),
      'Model Comparison'
    );
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.timelineSeries), 'Weekly Forecast 12w');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.horizons), 'Horizons 4-8-12w');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.scenarios), 'Scenarios A-J');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.cityForecasts.map(({ weeklySeries: _ws, ...rest }) => rest)), 'City Recommendations');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(r.storeForecasts), 'Store Forecasts');

    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_forecast_scenarios.xlsx"');
    res.send(buffer);
  });

  app.get('/api/export/forecast-csv', (req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to export forecast CSV.' });
    }
    const snap = computeAnalyticsSnapshot(currentDataset, parseFilters(req.query));
    if (!snap.forecastReport || !snap.forecastReport.available) {
      return res.status(404).json({ error: 'Forecast data unavailable.' });
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_forecast_summary.csv"');
    res.send(buildForecastCsv(snap.forecastReport));
  });

  app.get('/api/export/forecast-json', (req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to export forecast JSON.' });
    }
    const snap = computeAnalyticsSnapshot(currentDataset, parseFilters(req.query));
    if (!snap.forecastReport || !snap.forecastReport.available) {
      return res.status(404).json({ error: 'Forecast data unavailable.' });
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_forecast_scenarios.json"');
    res.send(JSON.stringify(snap.forecastReport, null, 2));
  });

  app.get('/api/export/forecast-sql', (req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to export forecast SQL.' });
    }
    const snap = computeAnalyticsSnapshot(currentDataset, parseFilters(req.query));
    res.setHeader('Content-Type', 'text/sql; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_forecast_mysql8.sql"');
    res.send(buildForecastSqlBundle(snap));
  });

  app.get('/api/export/forecast-md', (req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to export forecast methodology report.' });
    }
    const snap = computeAnalyticsSnapshot(currentDataset, parseFilters(req.query));
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_forecast_methodology.md"');
    res.send(buildForecastMarkdownReport(snap));
  });

  // --- Power BI Integration & Star-Schema Exports ---
  app.get('/api/powerbi/metadata', (req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to load Power BI metadata.' });
    }
    const snap = computeAnalyticsSnapshot(currentDataset, {});
    const meta = getPowerBiMetadata(currentDataset, snap);
    res.json(meta);
  });

  app.get('/api/powerbi/capabilities', (_req: Request, res: Response) => {
    const ready = currentStatus === 'ready' && !!currentDataset && currentDataset.orders.length > 0;
    const factOrdersRows = ready ? currentDataset!.orders.length : 0;
    const factRefundsRows = ready ? currentDataset!.cleaningReport.uniqueRefundRows : 0;
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      platform: process.platform,
      pbixSupported: false,
      pbixReason:
        'Genuine .pbix files require the proprietary Windows-only Microsoft Analysis Services engine (msmdsrv.exe) inside Power BI Desktop to compile the binary VertiPaq DataModel stream. This Linux server cannot produce a valid native .pbix file and will never rename a ZIP, CSV, or XLSX file to .pbix.',
      datasetReady: ready,
      factOrdersRows,
      factRefundsRows,
      deliverables: [
        {
          id: 'pbix',
          filename: 'Ziptto_Night_Owl_Analytics.pbix',
          format: 'PBIX',
          supported: false,
          url: '/api/export/powerbi-pbix',
          requiresDesktop: true,
        },
        {
          id: 'zip',
          filename: 'Ziptto_PowerBI_Data_Package.zip',
          format: 'ZIP',
          supported: true,
          url: '/api/export/powerbi-zip',
          requiresDesktop: false,
        },
        {
          id: 'xlsx',
          filename: 'Ziptto_Data_Model.xlsx',
          format: 'XLSX',
          supported: true,
          url: '/api/export/powerbi-xlsx',
          requiresDesktop: false,
        },
        {
          id: 'pdf',
          filename: 'Ziptto_Implementation_Guide.pdf',
          format: 'PDF',
          supported: true,
          url: 'client:pdf',
          requiresDesktop: false,
        },
        {
          id: 'dax',
          filename: 'Ziptto_DAX_Measures.txt',
          format: 'TXT',
          supported: true,
          url: '/api/export/powerbi-dax?format=txt',
          requiresDesktop: false,
        },
      ],
      alternativeWorkflow: [
        'Download Ziptto_PowerBI_Data_Package.zip from the Power BI Data Package card above.',
        'Open Downloads, right-click Ziptto_PowerBI_Data_Package.zip, and select Extract All (Windows Extract All) to a local folder.',
        'Open Microsoft Power BI Desktop on Windows.',
        'Select Get Data -> Text/CSV and import all 10 CSV files inside the extracted star_schema/ folder.',
        'Mark DimDate[date_key] as the Date Table, create all 14 relationships (11 active, R12 set to 1:1 Both, keep R07/R08/R13 inactive), create an empty _Measures table via Enter Data, and add all 20 DAX measures from Ziptto_DAX_Measures.txt.',
        'Build all six dashboard pages using Ziptto_Implementation_Guide.pdf and confirm every KPI matches the Reconciliation sheet.',
        'Go to File -> Save As and save the final project as Ziptto_Night_Owl_Analytics.pbix.',
      ],
    });
  });

  app.get('/api/export/powerbi-pbix', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.status(501).json({
      error: 'Native .pbix generation is not supported in this Linux server environment.',
      pbixSupported: false,
      platform: process.platform,
      reason:
        'A genuine Power BI Desktop (.pbix) report requires Microsoft Windows Power BI Desktop (Analysis Services VertiPaq engine) to compile the binary DataModel. Renaming a ZIP, CSV, or Excel file to .pbix produces a corrupt file and is intentionally blocked.',
      recommendedAction:
        'Download Ziptto_PowerBI_Data_Package.zip, Ziptto_Data_Model.xlsx, Ziptto_Implementation_Guide.pdf, and Ziptto_DAX_Measures.txt, then assemble and save Ziptto_Night_Owl_Analytics.pbix in Power BI Desktop on Windows.',
    });
  });

  const requireValidDatasetForPowerBi = (res: Response): boolean => {
    if (currentStatus !== 'ready' || !currentDataset) {
      res.status(404).json({ error: 'Upload the original 9-file Ziptto raw dataset first.' });
      return false;
    }
    if (currentDataset.orders.length === 0) {
      res.status(409).json({
        error:
          'Active dataset contains 0 cleaned delivered orders (the uploaded files do not match the raw orders.csv schema). Please re-upload your original 9-file Ziptto raw dataset ZIP — not the exported Power BI package.',
      });
      return false;
    }
    return true;
  };

  app.get('/api/export/powerbi-dax', (req: Request, res: Response) => {
    if (!requireValidDatasetForPowerBi(res) || !currentDataset) return;
    const snap = computeAnalyticsSnapshot(currentDataset, {});
    const meta = getPowerBiMetadata(currentDataset, snap);
    const asTxt = String(req.query.format || '').toLowerCase() === 'txt';
    const filename = asTxt ? 'Ziptto_DAX_Measures.txt' : 'ziptto_dax_measures.dax';
    const payload = Buffer.from(buildDaxFile(meta), 'utf-8');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(payload.length));
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-PowerBI-Measures', String(meta.daxMeasures.length));
    res.end(payload);
  });

  app.get('/api/export/powerbi-dictionary', (_req: Request, res: Response) => {
    if (!requireValidDatasetForPowerBi(res) || !currentDataset) return;
    const snap = computeAnalyticsSnapshot(currentDataset, {});
    const meta = getPowerBiMetadata(currentDataset, snap);
    const payload = Buffer.from(buildDataDictionaryCsv(meta), 'utf-8');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_data_dictionary.csv"');
    res.setHeader('Content-Length', String(payload.length));
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(payload);
  });

  app.get('/api/export/powerbi-diagram', (_req: Request, res: Response) => {
    if (!requireValidDatasetForPowerBi(res) || !currentDataset) return;
    const snap = computeAnalyticsSnapshot(currentDataset, {});
    const meta = getPowerBiMetadata(currentDataset, snap);
    const payload = Buffer.from(meta.mermaidDiagram + '\n', 'utf-8');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_relationship_diagram.mmd"');
    res.setHeader('Content-Length', String(payload.length));
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(payload);
  });

  app.get('/api/export/powerbi-layout-md', (_req: Request, res: Response) => {
    if (!requireValidDatasetForPowerBi(res) || !currentDataset) return;
    const snap = computeAnalyticsSnapshot(currentDataset, {});
    const meta = getPowerBiMetadata(currentDataset, snap);
    const payload = Buffer.from(buildLayoutSpecsMarkdown(meta), 'utf-8');
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_powerbi_implementation_guide.md"');
    res.setHeader('Content-Length', String(payload.length));
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(payload);
  });

  app.get('/api/export/powerbi-csv/:table', async (req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to export Power BI CSV tables.' });
    }
    const tableName = String(req.params.table || '').replace(/\.csv$/i, '');
    if (!/^[A-Za-z0-9_]+$/.test(tableName)) {
      return res.status(400).json({ error: 'Invalid table name.' });
    }
    if (tableName === 'FactOrders' || tableName === 'FactRefunds') {
      const tmpDir = path.join(UPLOAD_TMP, `pbi_csv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
      const cleanup = () => {
        try {
          if (fs.existsSync(tmpDir)) fs.rmSync(tmpDir, { recursive: true, force: true });
        } catch {
          // ignore cleanup failure
        }
      };
      try {
        const { factOrdersPath, factRefundsPath } = await writePowerBiFactCsvsToDir(currentDataset, RAW_DIR, tmpDir);
        const target = tableName === 'FactOrders' ? factOrdersPath : factRefundsPath;
        const stat = fs.statSync(target);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${tableName}.csv"`);
        res.setHeader('Content-Length', String(stat.size));
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        const rs = fs.createReadStream(target);
        rs.on('error', () => {
          cleanup();
          if (!res.headersSent) res.status(500).json({ error: `Failed to stream ${tableName}.csv` });
        });
        res.on('close', cleanup);
        res.on('finish', cleanup);
        return rs.pipe(res);
      } catch (err) {
        cleanup();
        return res.status(500).json({
          error: err instanceof Error ? err.message : `Failed to generate ${tableName}.csv`,
        });
      }
    }
    const snap = computeAnalyticsSnapshot(currentDataset, {});
    const smallTables = buildPowerBiSmallTables(currentDataset, snap, RAW_DIR);
    const matchKey = Object.keys(smallTables).find(
      (k) => path.basename(k, '.csv') === tableName
    );
    if (!matchKey) {
      return res.status(404).json({ error: `Unknown Power BI table: ${tableName}` });
    }
    const payload = Buffer.from(smallTables[matchKey], 'utf-8');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${tableName}.csv"`);
    res.setHeader('Content-Length', String(payload.length));
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(payload);
  });

  app.get('/api/export/powerbi-xlsx', (_req: Request, res: Response) => {
    if (!requireValidDatasetForPowerBi(res) || !currentDataset) return;
    const snap = computeAnalyticsSnapshot(currentDataset, {});
    const meta = getPowerBiMetadata(currentDataset, snap);
    const smallTables = buildPowerBiSmallTables(currentDataset, snap, RAW_DIR);
    const wb = XLSX.utils.book_new();

    const csvToSheet = (csv: string) => {
      const rows = parseCsv(csv, { skip_empty_lines: true, relax_column_count: true }) as string[][];
      return XLSX.utils.aoa_to_sheet(rows);
    };

    const trimSheetName = (name: string) => name.slice(0, 31).replace(/[:\\/?*[\]]/g, '_');

    // Sheet 1: Overview & PBIX Status Notice
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        { Section: 'Project', Detail: 'Ziptto Night Owl Analytics — Power BI Data Model Workbook' },
        { Section: 'PBIX Notice', Detail: meta.pbixNotice },
        { Section: 'FactOrders / FactRefunds', Detail: 'Full 316,981-row FactOrders.csv & 10,005-row FactRefunds.csv are included in the Power BI ZIP package to keep this Excel workbook fast and below row bloat.' },
        { Section: 'Anti-Double-Counting Rule 1', Detail: 'Refunds live exclusively in FactRefunds linked via original_order_id -> FactOrders[order_id].' },
        { Section: 'Anti-Double-Counting Rule 2', Detail: 'Fixed store-night overhead (Rs. 2,300/store-night) lives exclusively in FactProfitability (896 store-night rows including zero-order nights).' },
        { Section: 'Anti-Double-Counting Rule 3', Detail: 'A/B experiment evaluation uses FactExperiment at the assigned customer_id grain (42,000 rows).' },
        { Section: 'Generated At', Detail: new Date().toISOString() },
      ]),
      'Overview & Notice'
    );

    // 10 Summary sheets
    const summaryKeys: [string, string][] = [
      ['summary_tables/Summary_Executive_KPIs.csv', 'Exec KPIs'],
      ['summary_tables/Summary_Daily_Weekly_Orders.csv', 'Weekly Orders'],
      ['summary_tables/Summary_Night_vs_Day.csv', 'Night vs Day'],
      ['summary_tables/Summary_City_Profitability.csv', 'City Profitability'],
      ['summary_tables/Summary_Store_Profitability.csv', 'Store Profitability'],
      ['summary_tables/Summary_Customer_Analysis.csv', 'Customer Analysis'],
      ['summary_tables/Summary_AB_Experiment.csv', 'AB Experiment'],
      ['summary_tables/Summary_Forecast_Results.csv', 'Forecast Horizons'],
      ['summary_tables/Summary_Scenario_Comparisons.csv', 'Scenario Comparison'],
      ['summary_tables/Summary_Data_Quality.csv', 'Data Quality'],
    ];
    for (const [k, sheetTitle] of summaryKeys) {
      if (smallTables[k]) {
        XLSX.utils.book_append_sheet(wb, csvToSheet(smallTables[k]), trimSheetName(sheetTitle));
      }
    }

    // Small Star Schema dimensions & facts
    const modelKeys: [string, string][] = [
      ['star_schema/DimDate.csv', 'DimDate'],
      ['star_schema/DimCity.csv', 'DimCity'],
      ['star_schema/DimStore.csv', 'DimStore'],
      ['star_schema/DimRider.csv', 'DimRider'],
      ['star_schema/FactProfitability.csv', 'FactProfitability'],
      ['star_schema/FactForecast.csv', 'FactForecast'],
    ];
    for (const [k, sheetTitle] of modelKeys) {
      if (smallTables[k]) {
        XLSX.utils.book_append_sheet(wb, csvToSheet(smallTables[k]), trimSheetName(sheetTitle));
      }
    }

    // Metadata sheets
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        meta.dataDictionary.map((d) => ({
          Table: d.table,
          Column: d.column,
          Data_Type: d.dataType,
          Key_Role: d.keyRole,
          Description: d.description,
        }))
      ),
      'Data Dictionary'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        meta.daxMeasures.map((m) => ({
          Measure_Name: m.name,
          Table: m.table,
          Format: m.format,
          Validated_Value: m.validatedValue,
          DAX_Formula: m.formula,
          Definition: m.definition,
        }))
      ),
      'DAX Measures'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        meta.relationships.map((r) => ({
          From_Table: r.fromTable,
          From_Column: r.fromColumn,
          To_Table: r.toTable,
          To_Column: r.toColumn,
          Cardinality: r.cardinality,
          Cross_Filter: r.crossFilter,
          Active: r.active ? 'YES' : 'NO',
          Note: r.note,
        }))
      ),
      'Relationships'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        meta.dashboardPages.flatMap((p) =>
          p.visuals.map((v) => ({
            Page: p.pageNumber,
            Page_Title: p.title,
            Visual_Type: v.visualType,
            Visual_Title: v.title,
            Dataset: v.dataset,
            Axis: v.axis,
            Values: v.values,
            Slicers: p.slicers.join('; '),
            Notes: v.notes,
          }))
        )
      ),
      '6-Page Layout Specs'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        meta.reconciliation.map((r) => ({
          Metric: r.metric,
          Power_BI_DAX: r.powerBiDaxFormula,
          App_Validated: r.appValidatedValue,
          Star_Schema: r.starSchemaValue,
          Difference: r.difference,
          Status: r.status.toUpperCase(),
        }))
      ),
      'Reconciliation'
    );

    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', 'attachment; filename="Ziptto_Data_Model.xlsx"');
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-PowerBI-Sheets', String(wb.SheetNames.length));
    res.end(buffer);
  });

  app.get('/api/export/powerbi-zip', async (_req: Request, res: Response) => {
    if (!requireValidDatasetForPowerBi(res) || !currentDataset) return;

    const workDir = path.join(UPLOAD_TMP, `pbi_zip_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
    const zipPath = path.join(workDir, 'Ziptto_PowerBI_Data_Package.zip');
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      try {
        if (fs.existsSync(workDir)) fs.rmSync(workDir, { recursive: true, force: true });
      } catch {
        // ignore temp cleanup failure
      }
    };

    try {
      fs.mkdirSync(workDir, { recursive: true });
      const snap = computeAnalyticsSnapshot(currentDataset, {});
      const meta = getPowerBiMetadata(currentDataset, snap);
      const smallTables = buildPowerBiSmallTables(currentDataset, snap, RAW_DIR);
      const { factOrdersPath, factRefundsPath, factOrdersRows, factRefundsRows } =
        await writePowerBiFactCsvsToDir(currentDataset, RAW_DIR, path.join(workDir, 'facts'));

      const readme = `# Ziptto Night Owl Analytics — Power BI Assembly Package

> **Important Note:** ${meta.pbixNotice}

## Contents
- \`star_schema/\` — All 10 star-schema CSV tables (\`FactOrders.csv\`: ${factOrdersRows.toLocaleString('en-IN')} rows, \`FactRefunds.csv\`: ${factRefundsRows.toLocaleString('en-IN')} rows, \`FactExperiment.csv\`, \`FactProfitability.csv\`, \`FactForecast.csv\`, \`DimDate.csv\`, \`DimCustomer.csv\`, \`DimStore.csv\`, \`DimCity.csv\`, \`DimRider.csv\`)
- \`summary_tables/\` — 10 pre-aggregated analytical summary CSVs matching every validated module
- \`ziptto_dax_measures.dax\` — 20 validated DAX measures (17 required + 3 sensitivity/break-even measures)
- \`ziptto_data_dictionary.csv\` — Complete table/column types, keys, and definitions
- \`ziptto_relationship_diagram.mmd\` — Mermaid ER diagram source
- \`ziptto_dashboard_specs.md\` — Full 6-page layout specs, slicers, filters, visuals, and reconciliation checklist

## Quick Build Steps in Power BI Desktop
1. Extract this ZIP archive to a local folder.
2. Open Power BI Desktop -> Get Data -> Text/CSV and load all 10 files inside \`star_schema/\` (and optionally \`summary_tables/\`).
3. Confirm data types against \`ziptto_data_dictionary.csv\` and mark \`DimDate\` as a Date Table (\`date_key\`).
4. Wire active & inactive relationships exactly as specified in \`ziptto_dashboard_specs.md\` Section 2.
5. Create a blank \`_Measures\` table and paste every measure from \`ziptto_dax_measures.dax\`.
6. Build Pages 1-6 and confirm every headline KPI matches Section 6 (Reconciliation Checklist).
`;

      // Build standards-compliant PKZIP archive using archiver streaming to disk
      const expectedFiles =
        Object.keys(smallTables).length + // 8 small star-schema CSVs + 10 summary CSVs = 18
        2 + // FactOrders.csv + FactRefunds.csv
        5; // dax, dictionary, mmd, specs md, readme

      await new Promise<void>((resolve, reject) => {
        const output = fs.createWriteStream(zipPath);
       const archive = archiver('zip', {
  zlib: { level: 6 },
  forceZip64: false,
});
        let settled = false;
        const fail = (err: unknown) => {
          if (settled) return;
          settled = true;
          reject(err instanceof Error ? err : new Error(String(err)));
        };

        output.on('close', () => {
          if (settled) return;
          settled = true;
          resolve();
        });
        output.on('error', fail);
        archive.on('warning', (err) => {
          if (err.code === 'ENOENT') fail(err);
        });
        archive.on('error', fail);

        archive.pipe(output);

        // Add explicit directory entries for maximum Windows Explorer compatibility
        archive.append(Buffer.alloc(0), { name: 'star_schema/' });
        archive.append(Buffer.alloc(0), { name: 'summary_tables/' });

        // All 8 small star-schema CSVs + 10 summary CSVs
        for (const [relPath, content] of Object.entries(smallTables).sort(([a], [b]) => a.localeCompare(b))) {
          archive.append(Buffer.from(content, 'utf-8'), { name: relPath.replace(/\\/g, '/') });
        }

        // Full FactOrders.csv & FactRefunds.csv streamed directly from disk
        archive.file(factOrdersPath, { name: 'star_schema/FactOrders.csv' });
        archive.file(factRefundsPath, { name: 'star_schema/FactRefunds.csv' });

        // Documentation, DAX, Data Dictionary, ER diagram, Build instructions
        archive.append(Buffer.from(buildDaxFile(meta), 'utf-8'), { name: 'ziptto_dax_measures.dax' });
        archive.append(Buffer.from(buildDataDictionaryCsv(meta), 'utf-8'), { name: 'ziptto_data_dictionary.csv' });
        archive.append(Buffer.from(meta.mermaidDiagram + '\n', 'utf-8'), { name: 'ziptto_relationship_diagram.mmd' });
        archive.append(Buffer.from(buildLayoutSpecsMarkdown(meta), 'utf-8'), { name: 'ziptto_dashboard_specs.md' });
        archive.append(Buffer.from(readme, 'utf-8'), { name: 'README_BUILD_PBIX.md' });

        void archive.finalize();
      });

      // Verify ZIP integrity on disk before sending response
      const stat = fs.statSync(zipPath);
      if (stat.size < 100) {
        throw new Error(`Generated ZIP archive is unexpectedly small (${stat.size} bytes).`);
      }

      const fd = fs.openSync(zipPath, 'r');
      let sigHex = '';
      let eocdEntries = 0;
      try {
        const head = Buffer.alloc(4);
        fs.readSync(fd, head, 0, 4, 0);
        sigHex = head.toString('hex');
        if (sigHex !== '504b0304') {
          throw new Error(`Generated ZIP header signature invalid (${sigHex}).`);
        }
        const tailLen = Math.min(stat.size, 65557);
        const tail = Buffer.alloc(tailLen);
        fs.readSync(fd, tail, 0, tailLen, stat.size - tailLen);
        const eocdOffset = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
        if (eocdOffset === -1 || eocdOffset + 12 > tail.length) {
          throw new Error('Generated ZIP End-Of-Central-Directory record missing.');
        }
        eocdEntries = tail.readUInt16LE(eocdOffset + 10);
      } finally {
        fs.closeSync(fd);
      }

      if (eocdEntries < expectedFiles) {
        throw new Error(`Generated ZIP contains only ${eocdEntries} entries (expected >= ${expectedFiles + 2}).`);
      }

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="Ziptto_PowerBI_Data_Package.zip"');
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-PowerBI-Files', String(expectedFiles));
      res.setHeader('X-PowerBI-Entries', String(eocdEntries));
      res.setHeader('X-PowerBI-FactOrders-Rows', String(factOrdersRows));
      res.setHeader('X-PowerBI-FactRefunds-Rows', String(factRefundsRows));

      const rs = fs.createReadStream(zipPath);
      rs.on('error', (err) => {
        console.error('Error streaming Power BI ZIP:', err);
        cleanup();
        if (!res.headersSent) {
          res.status(500).json({ error: 'Failed while streaming Power BI ZIP archive.' });
        } else {
          res.destroy(err);
        }
      });
      res.on('close', cleanup);
      res.on('finish', cleanup);
      rs.pipe(res);
    } catch (err) {
      cleanup();
      console.error('Power BI ZIP generation failed:', err);
      if (!res.headersSent) {
        return res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to generate Power BI ZIP package.',
        });
      }
      res.destroy();
    }
  });

  app.get('/api/export/excel', (req: Request, res: Response) => {
    if (currentStatus !== 'ready' || !currentDataset) {
      return res.status(404).json({ error: 'Upload the dataset first to export the Excel KPI summary.' });
    }
    const filters = parseFilters(req.query);
    const snap = computeAnalyticsSnapshot(currentDataset, filters);
    const wb = XLSX.utils.book_new();

    if (snap.kpis) {
      const kpiSheet = XLSX.utils.json_to_sheet([
        { Metric: 'Total Delivered Orders (Post-Launch)', Value: snap.kpis.totalDeliveredOrders },
        { Metric: 'Total GMV (INR)', Value: snap.kpis.totalGmv },
        { Metric: 'Total Refunds (INR)', Value: snap.kpis.totalRefunds },
        { Metric: 'Net GMV (INR)', Value: snap.kpis.netGmv },
        { Metric: 'Night Orders', Value: snap.kpis.nightOrders },
        { Metric: 'Night Order Share (%)', Value: snap.kpis.nightOrderPct },
        { Metric: 'Day Order Share (%)', Value: snap.kpis.dayOrderPct },
        { Metric: 'Night Net Revenue (INR)', Value: snap.kpis.nightNetRevenue },
        { Metric: 'Night Rider Cost (INR)', Value: snap.kpis.nightRiderCost },
        { Metric: 'Night Packaging Cost (INR)', Value: snap.kpis.nightPackagingCost },
        { Metric: 'Night Store Overhead incl. Zero-Order Nights (INR)', Value: snap.kpis.nightStoreOverhead },
        { Metric: 'Zero-Order Store-Nights', Value: snap.kpis.zeroOrderStoreNights },
        { Metric: 'Night Contribution Margin (INR)', Value: snap.kpis.nightContributionMargin },
        { Metric: 'Night CM per Order (INR)', Value: snap.kpis.nightCmPerOrder },
        { Metric: 'Day Contribution Margin (INR)', Value: snap.kpis.dayContributionMargin },
        { Metric: 'Day CM per Order (INR)', Value: snap.kpis.dayCmPerOrder },
        { Metric: 'Night Repeat Rate (%)', Value: snap.kpis.nightRepeatRate },
        { Metric: 'Average Order Value (INR)', Value: snap.kpis.averageOrderValue },
        { Metric: 'Night On-Time (%)', Value: snap.kpis.nightOnTimePct },
        { Metric: 'Day On-Time (%)', Value: snap.kpis.dayOnTimePct },
      ]);
      XLSX.utils.book_append_sheet(wb, kpiSheet, 'Executive KPIs');
    }

    if (snap.segmentComparison.length) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(snap.segmentComparison), 'Night vs Day');
    }
    if (snap.cityMetrics.length) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(snap.cityMetrics), 'City Performance');
    }
    if (snap.hourlyMetrics.length) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(snap.hourlyMetrics), 'Hourly Economics');
    }
    if (snap.storeMetrics.length) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(snap.storeMetrics), 'Store-Night Matrix');
    }
    if (snap.sqlQuestions.length) {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(
          snap.sqlQuestions.map((q) => ({
            Question_ID: q.id,
            Scope: q.scope,
            Question: q.question,
            Calculated_Answer: q.answerHeadline,
            Detail: q.answerDetail,
          }))
        ),
        '12 SQL Answers'
      );
    }

    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', 'attachment; filename="ziptto_night_owl_kpi_summary.xlsx"');
    res.send(buffer);
  });

  // Ensure Multer & body errors always return clean JSON instead of HTML stack traces
  app.use((err: unknown, req: Request, res: Response, next: express.NextFunction) => {
    if (err && req.path.startsWith('/api/')) {
      const msg = err instanceof Error ? err.message : String(err);
      const status = (err as { status?: number })?.status || (err instanceof multer.MulterError ? 413 : 500);
      return res.status(status).json({ status: 'error', error: msg });
    }
    next(err);
  });

  // Dev Vite middleware or production static files
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ziptto Night Owl Analytics server running on http://localhost:${PORT}`);
  });
  // Generous timeouts for large dataset transfers & ZIP exports
  server.requestTimeout = 300000;
  server.headersTimeout = 310000;
  server.keepAliveTimeout = 65000;
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
