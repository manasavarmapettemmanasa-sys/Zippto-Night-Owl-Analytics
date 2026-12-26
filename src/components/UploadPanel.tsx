import React, { useEffect, useRef, useState } from 'react';
import { UploadCloud, FileArchive, Trash2, Loader2, AlertCircle, CheckCircle2, Search, Download } from 'lucide-react';
import { AnalyticsSnapshotResponse } from '../../shared/types';
import { fmtBytes, fmtNumber } from '../utils/format';
import { StatusText } from './UiPrimitives';

interface UploadPanelProps {
  snapshot: AnalyticsSnapshotResponse;
  onUploaded: (snap: AnalyticsSnapshotResponse) => void;
  onReset: () => void;
}

interface UploadErrorDetails {
  message: string;
  format?: string;
  requiredFormat?: string;
  missingFiles?: string[];
  detectedFiles?: string[];
}

interface DatasetDiscoveryInfo {
  rawDatasetFound: boolean;
  sourceType: 'directory' | 'zip' | null;
  discoveredPath: string | null;
  searchedLocations: string[];
  zipArchivesFound: string[];
  detectedPowerBiFiles: string[];
  missingRawFiles: string[];
  downloadUrlConfigured: boolean;
  message: string;
}

export function UploadPanel({ snapshot, onUploaded, onReset }: UploadPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<UploadErrorDetails | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [discovery, setDiscovery] = useState<DatasetDiscoveryInfo | null>(null);
  const [checkingDiscovery, setCheckingDiscovery] = useState(false);

  const runDiscovery = async () => {
    setCheckingDiscovery(true);
    try {
      const res = await fetch(`/api/dataset/discover?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as DatasetDiscoveryInfo;
        setDiscovery(data);
      }
    } catch {
      // ignore transient network check error
    } finally {
      setCheckingDiscovery(false);
    }
  };

  useEffect(() => {
    if (snapshot.status !== 'ready') {
      void runDiscovery();
    }
  }, [snapshot.status]);

  const pollUntilReadyAndRefresh = async () => {
    const maxPolls = 240;
    let finalReady = false;
    for (let i = 0; i < maxPolls; i++) {
      await new Promise((r) => setTimeout(r, 1200));
      const stRes = await fetch(`/api/upload/status?t=${Date.now()}`, { cache: 'no-store' });
      if (!stRes.ok) continue;
      const stData = (await stRes.json()) as Record<string, unknown>;
      if (stData.uploadState === 'processing' || stData.status === 'processing') {
        setStatusMsg(String(stData.progress || 'Processing dataset in streaming mode...'));
      } else if (stData.uploadState === 'failed') {
        throw new Error(String(stData.uploadError || stData.error || 'Dataset processing failed. Previous data preserved.'));
      } else if (stData.status === 'error') {
        throw new Error(String(stData.error || 'Dataset processing failed on server.'));
      } else if (stData.status === 'ready') {
        finalReady = true;
        break;
      }
    }
    if (!finalReady) {
      throw new Error('Dataset processing timed out. Please check the server status and try again.');
    }
    setStatusMsg('Finalizing dashboard snapshot...');
    const snapRes = await fetch(`/api/snapshot?t=${Date.now()}`, { cache: 'no-store' });
    const snapData = (await snapRes.json()) as AnalyticsSnapshotResponse & { error?: string };
    if (!snapRes.ok) {
      throw new Error(String(snapData.error || 'Dataset loaded, but snapshot failed to load.'));
    }
    setStatusMsg(null);
    onUploaded(snapData);
  };

  const handleRecoverLocal = async () => {
    setUploadError(null);
    setUploading(true);
    setStatusMsg('Scanning project storage for original 9-file raw dataset...');
    try {
      const res = await fetch('/api/dataset/recover', { method: 'POST', cache: 'no-store' });
      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        await runDiscovery();
        setUploadError({
          message: String(data.error || 'Original 9-file raw dataset was not found in project folders.'),
          missingFiles: Array.isArray(data.missingFiles) ? (data.missingFiles as unknown[]).map(String) : undefined,
        });
        setStatusMsg(null);
        return;
      }
      await pollUntilReadyAndRefresh();
    } catch (err) {
      setUploadError({ message: err instanceof Error ? err.message : 'Unable to recover dataset.' });
      setStatusMsg(null);
    } finally {
      setUploading(false);
    }
  };

  const handleDownloadOriginal = async () => {
    setUploadError(null);
    setUploading(true);
    setStatusMsg('Requesting original dataset from configured source URL...');
    try {
      const res = await fetch('/api/dataset/download-original', { method: 'POST', cache: 'no-store' });
      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        setUploadError({
          message: String(data.error || 'Original dataset download URL is not configured in this project.'),
          missingFiles: Array.isArray(data.missingFiles) ? (data.missingFiles as unknown[]).map(String) : undefined,
        });
        setStatusMsg(null);
        return;
      }
      await pollUntilReadyAndRefresh();
    } catch (err) {
      setUploadError({ message: err instanceof Error ? err.message : 'Failed to download original dataset.' });
      setStatusMsg(null);
    } finally {
      setUploading(false);
    }
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setUploadError(null);
    setUploading(true);
    setStatusMsg('Initializing upload session...');

    const parseJsonSafe = async (res: Response): Promise<Record<string, unknown>> => {
      const text = await res.text();
      if (!text) return {};
      try {
        return JSON.parse(text) as Record<string, unknown>;
      } catch {
        return { error: `HTTP ${res.status}: ${text.slice(0, 180)}` };
      }
    };

    try {
      // 1. Initialize chunked upload session
      const initRes = await fetch('/api/upload/init', {
        method: 'POST',
        cache: 'no-store',
      });
      const initData = await parseJsonSafe(initRes);
      if (!initRes.ok || typeof initData.uploadId !== 'string') {
        throw new Error(String(initData.error || `Could not start upload session (HTTP ${initRes.status}).`));
      }
      const uploadId = initData.uploadId;

      // 2. Upload each file in 3 MB binary chunks (bypasses proxy body-size limits & timeouts)
      const CHUNK_SIZE = 3 * 1024 * 1024;
      const totalBytesAll = Math.max(1, files.reduce((s, f) => s + f.size, 0));
      let uploadedBytesAll = 0;
      const manifest: { fileName: string; totalChunks: number }[] = [];

      for (const file of files) {
        if (file.size === 0) {
          throw new Error(`File "${file.name}" is empty (0 bytes).`);
        }
        const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
        for (let idx = 0; idx < totalChunks; idx++) {
          const start = idx * CHUNK_SIZE;
          const end = Math.min(file.size, start + CHUNK_SIZE);
          const slice = file.slice(start, end);
          const pct = Math.min(99, Math.round(((uploadedBytesAll + start) / totalBytesAll) * 100));
          setStatusMsg(
            `Uploading ${file.name} (${pct}% · ${fmtBytes(uploadedBytesAll + start)} / ${fmtBytes(totalBytesAll)})...`
          );

          let chunkOk = false;
          let lastErr = '';
          for (let attempt = 1; attempt <= 3; attempt++) {
            try {
              const qs = new URLSearchParams({
                uploadId,
                fileName: file.name,
                chunkIndex: String(idx),
              });
              const chunkRes = await fetch(`/api/upload/chunk?${qs.toString()}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/octet-stream' },
                body: slice,
                cache: 'no-store',
              });
              const chunkData = await parseJsonSafe(chunkRes);
              if (!chunkRes.ok) {
                throw new Error(String(chunkData.error || `Chunk ${idx + 1} rejected (HTTP ${chunkRes.status})`));
              }
              chunkOk = true;
              break;
            } catch (err) {
              lastErr = err instanceof Error ? err.message : 'Network error sending chunk.';
              if (attempt < 3) {
                await new Promise((r) => setTimeout(r, 800 * attempt));
              }
            }
          }
          if (!chunkOk) {
            throw new Error(`Upload interrupted on "${file.name}" (part ${idx + 1}/${totalChunks}): ${lastErr}`);
          }
        }
        uploadedBytesAll += file.size;
        manifest.push({ fileName: file.name, totalChunks });
      }

      // 3. Assemble files, extract ZIP, and trigger background streaming ingestion (returns 202 immediately)
      setStatusMsg('Extracting archive & starting streaming cleaning pipeline...');
      const completeRes = await fetch('/api/upload/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uploadId, files: manifest }),
        cache: 'no-store',
      });
      const completeData = await parseJsonSafe(completeRes);
      if (!completeRes.ok) {
        setUploadError({
          message: String(completeData.error || `Failed to assemble upload (HTTP ${completeRes.status}).`),
          format: typeof completeData.format === 'string' ? completeData.format : undefined,
          requiredFormat: typeof completeData.requiredFormat === 'string' ? completeData.requiredFormat : undefined,
          missingFiles: Array.isArray(completeData.missingFiles)
            ? (completeData.missingFiles as unknown[]).map(String)
            : undefined,
          detectedFiles: Array.isArray(completeData.detectedFiles)
            ? (completeData.detectedFiles as unknown[]).map(String)
            : undefined,
        });
        setStatusMsg(null);
        return;
      }

      // 4. Poll lightweight status endpoint until background ingestion finishes
      const maxPolls = 240; // up to ~5 minutes for huge datasets
      let finalReady = false;
      for (let i = 0; i < maxPolls; i++) {
        await new Promise((r) => setTimeout(r, 1200));
        const stRes = await fetch(`/api/upload/status?t=${Date.now()}`, { cache: 'no-store' });
        const stData = await parseJsonSafe(stRes);
        if (!stRes.ok) continue;
        if (stData.uploadState === 'processing' || stData.status === 'processing') {
          setStatusMsg(String(stData.progress || 'Processing dataset in streaming mode...'));
        } else if (stData.uploadState === 'failed') {
          throw new Error(String(stData.uploadError || stData.error || 'Dataset processing failed. Previous data preserved.'));
        } else if (stData.status === 'error') {
          throw new Error(String(stData.error || 'Dataset processing failed on server.'));
        } else if (stData.status === 'ready') {
          finalReady = true;
          break;
        }
      }
      if (!finalReady) {
        throw new Error('Dataset processing timed out. Please check the server status and try again.');
      }

      setStatusMsg('Finalizing dashboard snapshot...');
      const snapRes = await fetch(`/api/snapshot?t=${Date.now()}`, { cache: 'no-store' });
      const snapData = await parseJsonSafe(snapRes);
      if (!snapRes.ok) {
        throw new Error(String(snapData.error || 'Dataset uploaded, but snapshot failed to load.'));
      }
      setStatusMsg(null);
      onUploaded(snapData as unknown as AnalyticsSnapshotResponse);
    } catch (err) {
      setUploadError({
        message: err instanceof Error ? err.message : 'Unable to upload dataset.',
      });
      setStatusMsg(null);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void handleFiles(e.dataTransfer.files);
  };

  const presentCount = snapshot.datasetMeta.fileInventory.filter((f) => f.present).length;

  return (
    <div className="space-y-6">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`bg-white border-2 border-dashed rounded-xl p-8 transition-colors text-center ${
          dragging ? 'border-blue-600 bg-blue-50/40' : 'border-slate-300 hover:border-slate-400'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".zip,.csv,.json,.md,.txt"
          className="hidden"
          onChange={(e) => void handleFiles(e.target.files)}
        />
        <div className="w-12 h-12 rounded-xl bg-navy-900 text-white mx-auto flex items-center justify-center mb-3">
          {uploading ? <Loader2 className="w-6 h-6 animate-spin" /> : <FileArchive className="w-6 h-6" />}
        </div>
        <h3 className="text-base font-semibold text-slate-900">
          {snapshot.status === 'ready'
            ? 'Replace or Re-upload Ziptto Dataset'
            : 'Upload Original Ziptto Dataset ZIP'}
        </h3>
        <p className="text-sm text-slate-500 mt-1 max-w-xl mx-auto">
          Drop the original <span className="font-mono text-slate-700">.zip</span> archive or select individual dataset files
          (<span className="font-mono text-slate-700">orders.csv</span>, <span className="font-mono text-slate-700">customers.csv</span>,{' '}
          <span className="font-mono text-slate-700">stores.csv</span>, <span className="font-mono text-slate-700">cost_sheet.json</span>, etc.).
          Processed server-side in streaming mode for 340,000+ rows.
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            <UploadCloud className="w-4 h-4" />
            {uploading ? 'Processing Dataset...' : 'Select ZIP or CSV Files'}
          </button>
          {snapshot.status === 'ready' && (
            <button
              disabled={uploading}
              onClick={onReset}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Clear Loaded Dataset
            </button>
          )}
        </div>

        {statusMsg && (
          <p className="mt-3 text-xs font-medium text-blue-700">{statusMsg}</p>
        )}
        {snapshot.status === 'ready' && !uploadError && !statusMsg && (
          <div className="mt-4 max-w-2xl mx-auto bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5 flex items-start gap-2 text-left text-xs text-emerald-900">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>
              <strong>{presentCount} of 9 expected files loaded</strong>
              {snapshot.cleaningReport ? (
                <>
                  {' '}
                  · {fmtNumber(snapshot.cleaningReport.originalOrderRows)} raw rows read →{' '}
                  {fmtNumber(snapshot.cleaningReport.finalCleanedDeliveredAll16Weeks)} cleaned delivered orders processed (
                  {fmtNumber(snapshot.cleaningReport.finalCleanedDeliveredSinceLaunch)} post-launch).
                </>
              ) : null}
            </span>
          </div>
        )}
        {(uploadError || snapshot.error) && (
          <div className="mt-4 max-w-2xl mx-auto bg-rose-50 border border-rose-200 rounded-lg px-4 py-3 flex items-start gap-2 text-left text-xs text-rose-900">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <div className="space-y-1.5">
              <p className="font-medium">{uploadError?.message || snapshot.error}</p>
              {uploadError?.missingFiles && uploadError.missingFiles.length > 0 && (
                <p className="text-rose-800">
                  <strong>Missing expected files ({uploadError.missingFiles.length}/9):</strong>{' '}
                  <span className="font-mono">{uploadError.missingFiles.join(', ')}</span>
                </p>
              )}
              {uploadError?.detectedFiles && uploadError.detectedFiles.length > 0 && (
                <p className="text-rose-700">
                  <strong>Detected in upload:</strong>{' '}
                  <span className="font-mono">{uploadError.detectedFiles.slice(0, 12).join(', ')}</span>
                </p>
              )}
              {uploadError?.requiredFormat && (
                <p className="text-rose-800">
                  <strong>Required format:</strong> {uploadError.requiredFormat}
                </p>
              )}
            </div>
          </div>
        )}
        {snapshot.status !== 'ready' && (
          <div className="mt-5 max-w-2xl mx-auto bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 text-left text-xs text-slate-700 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-slate-900">Dataset Recovery &amp; Source Check</div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={uploading || checkingDiscovery}
                  onClick={() => void handleRecoverLocal()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-60 text-[11px] font-medium text-slate-800 cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  {checkingDiscovery ? 'Scanning...' : 'Scan & Recover Local Dataset'}
                </button>
                <button
                  type="button"
                  disabled={uploading || !discovery?.downloadUrlConfigured}
                  onClick={() => void handleDownloadOriginal()}
                  title={
                    discovery?.downloadUrlConfigured
                      ? 'Download original raw dataset ZIP from configured ORIGINAL_DATASET_URL'
                      : 'No original dataset URL is configured in project docs or server environment'
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed text-[11px] font-medium text-slate-800 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Original Dataset
                </button>
              </div>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              {discovery?.message ||
                'Checking project folders for the original 9-file raw Ziptto dataset ZIP...'}
            </p>
            {discovery && !discovery.downloadUrlConfigured && (
              <p className="text-[11px] text-amber-800">
                Automatic download is unavailable because no original dataset URL exists in the project documentation or{' '}
                <span className="font-mono">ORIGINAL_DATASET_URL</span> environment secret. Please upload your original 9-file raw dataset ZIP above.
              </p>
            )}
          </div>
        )}
      </div>

      {/* 9-File Dataset Inventory Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h4 className="text-sm font-semibold text-slate-900">Dataset File Inventory</h4>
            <p className="text-xs text-slate-500 mt-0.5">
              {presentCount} of 9 expected files loaded
              {snapshot.datasetMeta.sourceLabel ? ` · Source: ${snapshot.datasetMeta.sourceLabel}` : ''}
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Expected File</th>
                <th className="py-2.5 px-4 font-semibold">Status</th>
                <th className="py-2.5 px-4 font-semibold text-right">Size</th>
                <th className="py-2.5 px-4 font-semibold text-right">Rows</th>
                <th className="py-2.5 px-4 font-semibold">Detected Columns</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {snapshot.datasetMeta.fileInventory.map((f) => (
                <tr key={f.expectedName} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-mono text-slate-900 font-medium">
                    {f.matchedName || f.expectedName}
                  </td>
                  <td className="py-2.5 px-4">
                    <StatusText
                      status={f.present ? 'passed' : 'pending'}
                      label={f.present ? 'Loaded' : 'Not uploaded'}
                    />
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-600">
                    {fmtBytes(f.sizeBytes)}
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-600">
                    {f.rowCount !== null ? fmtNumber(f.rowCount) : '—'}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 max-w-md truncate">
                    {f.columns.length > 0 ? f.columns.join(', ') : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Dynamic Column Mappings */}
      {snapshot.datasetMeta.columnMappings.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h4 className="text-sm font-semibold text-slate-900">Detected Schema Mapping (orders.csv)</h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Actual column names mapped dynamically from the uploaded file without assumptions.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Analytical Role</th>
                  <th className="py-2.5 px-4 font-semibold">Detected Column</th>
                  <th className="py-2.5 px-4 font-semibold">Status</th>
                  <th className="py-2.5 px-4 font-semibold">Handling Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {snapshot.datasetMeta.columnMappings.map((m) => (
                  <tr key={m.role} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-medium text-slate-900">{m.role}</td>
                    <td className="py-2.5 px-4 font-mono text-blue-700">
                      {m.detectedColumn ?? '—'}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusText
                        status={
                          m.status === 'mapped'
                            ? 'passed'
                            : m.status === 'derived'
                            ? 'warning'
                            : 'unresolved'
                        }
                        label={m.status === 'mapped' ? 'Mapped' : m.status === 'derived' ? 'Derived' : 'Missing'}
                      />
                    </td>
                    <td className="py-2.5 px-4 text-slate-500">{m.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
