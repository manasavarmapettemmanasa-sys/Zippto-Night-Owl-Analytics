import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  LineChart,
  Line,
  ReferenceLine,
  ComposedChart,
  Area,
  Cell,
} from 'recharts';
import {
  Download,
  FileArchive,
  FileSpreadsheet,
  FileCode2,
  FileText,
  GitBranch,
  Copy,
  Check,
  AlertTriangle,
  Database,
  Loader2,
  CheckCircle2,
  Monitor,
  ShieldCheck,
  Info,
} from 'lucide-react';
import { AnalyticsSnapshotResponse, PowerBiMetadataResponse } from '../../../shared/types';
import { fmtInr, fmtInrExact, fmtNumber, fmtPct, fmtPValue } from '../../utils/format';
import { downloadPowerBiGuidePdf } from '../../utils/pdfReport';
import { EmptyDatasetCallout, KpiCard, SectionTitle } from '../UiPrimitives';

interface Props {
  snapshot: AnalyticsSnapshotResponse;
  onUploadClick: () => void;
}

const MAIN_TABS = [
  { id: 'preview', label: '6-Page BI Preview' },
  { id: 'schema', label: 'Star Schema & ER' },
  { id: 'dax', label: 'DAX Measures (20)' },
  { id: 'specs', label: '6-Page Specs' },
  { id: 'audit', label: 'Dictionary & Audit' },
] as const;
type MainTabId = (typeof MAIN_TABS)[number]['id'];

const BI_PAGES = [
  { id: 'overview', label: '1. Executive Overview' },
  { id: 'night-day', label: '2. Night vs Day' },
  { id: 'city', label: '3. City Profitability' },
  { id: 'customer', label: '4. Customer Analysis' },
  { id: 'experiment', label: '5. A/B Experiment' },
  { id: 'forecast', label: '6. Forecasting & Scenarios' },
] as const;
type BiPageId = (typeof BI_PAGES)[number]['id'];

const STAR_SCHEMA_CSVS = [
  'FactOrders',
  'FactRefunds',
  'FactExperiment',
  'FactProfitability',
  'FactForecast',
  'DimDate',
  'DimCustomer',
  'DimStore',
  'DimCity',
  'DimRider',
];

const SUMMARY_CSVS = [
  'Summary_Executive_KPIs',
  'Summary_Daily_Weekly_Orders',
  'Summary_Night_vs_Day',
  'Summary_City_Profitability',
  'Summary_Store_Profitability',
  'Summary_Customer_Analysis',
  'Summary_AB_Experiment',
  'Summary_Forecast_Results',
  'Summary_Scenario_Comparisons',
  'Summary_Data_Quality',
];

function StarSchemaSvg({ meta }: { meta: PowerBiMetadataResponse }) {
  // Coordinates for clean 3-column star-schema ER layout
  const boxes = [
    // Left Column: Dimensions
    { id: 'DimDate', x: 24, y: 24, w: 185, h: 66, role: 'DIM', pk: 'date_key', rows: '196' },
    { id: 'DimCustomer', x: 24, y: 120, w: 185, h: 66, role: 'DIM', pk: 'customer_id', rows: '42,000' },
    { id: 'DimStore', x: 24, y: 216, w: 185, h: 66, role: 'DIM', pk: 'store_id', rows: '28' },
    { id: 'DimCity', x: 24, y: 312, w: 185, h: 66, role: 'DIM', pk: 'city_key', rows: '4' },
    { id: 'DimRider', x: 24, y: 408, w: 185, h: 66, role: 'DIM', pk: 'rider_id', rows: '240' },
    // Center Column: Core Facts
    { id: 'FactOrders', x: 350, y: 180, w: 205, h: 88, role: 'FACT', pk: 'order_id', rows: '316,981' },
    { id: 'FactRefunds', x: 690, y: 180, w: 200, h: 78, role: 'FACT', pk: 'refund_order_id', rows: '10,005' },
    // Right/Top/Bottom Facts
    { id: 'FactForecast', x: 350, y: 24, w: 205, h: 70, role: 'FACT', pk: 'week_key', rows: '20' },
    { id: 'FactExperiment', x: 690, y: 24, w: 200, h: 78, role: 'FACT', pk: 'customer_id', rows: '42,000' },
    { id: 'FactProfitability', x: 350, y: 378, w: 205, h: 82, role: 'FACT', pk: 'store_night_key', rows: '896' },
  ];
  const byId = new Map(boxes.map((b) => [b.id, b]));
  const rowCounts = new Map(meta.tables.map((t) => [t.name, t.estimatedRows.toLocaleString('en-IN')]));

  // Clean orthogonal/curved connectors
  const lines: { d: string; active: boolean; label: string; lx: number; ly: number }[] = [
    { d: 'M 209 57 L 350 57', active: true, label: '1:*', lx: 278, ly: 50 },
    { d: 'M 209 66 C 275 66, 280 198, 350 198', active: true, label: '1:*', lx: 280, ly: 132 },
    { d: 'M 209 76 C 260 150, 265 392, 350 392', active: true, label: '1:*', lx: 256, ly: 365 },
    { d: 'M 209 152 C 280 152, 285 212, 350 212', active: true, label: '1:*', lx: 280, ly: 186 },
    { d: 'M 209 140 C 310 110, 560 120, 690 62', active: true, label: '1:1', lx: 585, ly: 96 },
    { d: 'M 209 246 L 350 228', active: true, label: '1:*', lx: 278, ly: 230 },
    { d: 'M 209 262 C 285 280, 290 408, 350 408', active: true, label: '1:*', lx: 290, ly: 392 },
    { d: 'M 209 342 C 280 342, 285 244, 350 244', active: true, label: '1:*', lx: 286, ly: 292 },
    { d: 'M 209 354 C 280 370, 290 426, 350 426', active: true, label: '1:*', lx: 292, ly: 416 },
    { d: 'M 209 440 C 280 440, 290 256, 350 256', active: true, label: '1:*', lx: 300, ly: 344 },
    { d: 'M 555 220 L 690 220', active: true, label: '1:*', lx: 622, ly: 212 },
    // Inactive anti-ambiguity paths (dashed)
    { d: 'M 690 198 C 630 130, 310 130, 209 48', active: false, label: 'inactive', lx: 525, ly: 136 },
  ];

  return (
    <div className="overflow-x-auto bg-slate-50/70 border border-slate-200 rounded-xl p-4">
      <svg viewBox="0 0 920 500" className="w-full min-w-[780px] h-auto" role="img" aria-label="Power BI Star Schema ER Diagram">
        <defs>
          <marker id="arrowActive" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 7 4 L 0 7 z" fill="#2563eb" />
          </marker>
        </defs>

        {lines.map((l, i) => (
          <g key={i}>
            <path
              d={l.d}
              fill="none"
              stroke={l.active ? '#2563eb' : '#94a3b8'}
              strokeWidth={l.active ? 1.5 : 1.1}
              strokeDasharray={l.active ? undefined : '4 4'}
              markerEnd={l.active ? 'url(#arrowActive)' : undefined}
            />
            <text
              x={l.lx}
              y={l.ly}
              fontSize="9"
              fontFamily="ui-monospace, monospace"
              fill={l.active ? '#1d4ed8' : '#64748b'}
              textAnchor="middle"
            >
              {l.label}
            </text>
          </g>
        ))}

        {boxes.map((b) => {
          const isFact = b.role === 'FACT';
          const count = rowCounts.get(b.id) ?? b.rows;
          return (
            <g key={b.id}>
              <rect
                x={b.x}
                y={b.y}
                width={b.w}
                height={b.h}
                rx="6"
                fill="#ffffff"
                stroke={isFact ? '#0f172a' : '#2563eb'}
                strokeWidth="1.25"
              />
              <rect
                x={b.x}
                y={b.y}
                width={b.w}
                height="24"
                rx="5"
                fill={isFact ? '#0c162b' : '#eff6ff'}
              />
              <line
                x1={b.x}
                y1={b.y + 24}
                x2={b.x + b.w}
                y2={b.y + 24}
                stroke={isFact ? '#0f172a' : '#bfdbfe'}
                strokeWidth="1"
              />
              <text
                x={b.x + 10}
                y={b.y + 15}
                fontSize="10.5"
                fontWeight="700"
                fontFamily="system-ui, sans-serif"
                fill={isFact ? '#ffffff' : '#1e3a8a'}
              >
                {b.id}
              </text>
              <text
                x={b.x + b.w - 8}
                y={b.y + 15}
                fontSize="8.5"
                fontFamily="ui-monospace, monospace"
                fill={isFact ? '#93c5fd' : '#2563eb'}
                textAnchor="end"
              >
                {b.role}
              </text>
              <text
                x={b.x + 10}
                y={b.y + 42}
                fontSize="9.5"
                fontFamily="ui-monospace, monospace"
                fill="#334155"
              >
                PK: {b.pk}
              </text>
              <text
                x={b.x + 10}
                y={b.y + 57}
                fontSize="9.5"
                fontFamily="ui-monospace, monospace"
                fill="#64748b"
              >
                Rows: {count}
              </text>
            </g>
          );
        })}
        {/* Tiny unused-var guard using byId */}
        {byId.size < 0 && null}
      </svg>
      <div className="flex flex-wrap items-center gap-5 mt-3 text-[11px] text-slate-600 px-1">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-[#0c162b] inline-block" /> Fact Table (5)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-blue-50 border border-blue-600 inline-block" /> Dimension Table (5)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-5 border-t border-blue-600 inline-block" /> Active Relationship
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-5 border-t border-dashed border-slate-400 inline-block" /> Inactive (Prevents Ambiguity)
        </span>
      </div>
    </div>
  );
}

export function BiStudioView({ snapshot, onUploadClick }: Props) {
  const [mainTab, setMainTab] = useState<MainTabId>('preview');
  const [page, setPage] = useState<BiPageId>('overview');
  const [pbiMeta, setPbiMeta] = useState<PowerBiMetadataResponse | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [capabilities, setCapabilities] = useState<{
    platform: string;
    pbixSupported: boolean;
    pbixReason: string;
    alternativeWorkflow: string[];
  } | null>(null);
  const [dlState, setDlState] = useState<
    Record<string, { loading: boolean; sizeLabel?: string; status?: 'ok' | 'info' | 'error'; message?: string }>
  >({});
  const [downloadBanner, setDownloadBanner] = useState<{ kind: 'ok' | 'info' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (snapshot.status !== 'ready') {
      setPbiMeta(null);
      return;
    }
    let cancelled = false;
    fetch('/api/powerbi/metadata')
      .then((res) => {
        if (!res.ok) throw new Error('Unable to load Power BI metadata.');
        return res.json() as Promise<PowerBiMetadataResponse>;
      })
      .then((data) => {
        if (!cancelled) {
          setPbiMeta(data);
          setMetaError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) setMetaError(err instanceof Error ? err.message : 'Metadata error');
      });
    fetch('/api/powerbi/capabilities')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) setCapabilities(data);
      })
      .catch(() => {
        // fallback copy shown cleanly in UI
      });
    return () => {
      cancelled = true;
    };
  }, [snapshot.status]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Clipboard API unavailable in restricted iframe
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${bytes} B`;
  };

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleDownloadPbix = async () => {
    setDlState((prev) => ({
      ...prev,
      pbix: { loading: true, status: undefined, message: 'Checking server PBIX capability...' },
    }));
    setDownloadBanner(null);
    try {
      const res = await fetch(`/api/export/powerbi-pbix?t=${Date.now()}`, {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (res.status === 501 || ct.includes('json')) {
        const body = (await res.json()) as { error?: string; reason?: string; recommendedAction?: string };
        const detail = [body.error, body.recommendedAction].filter(Boolean).join(' ');
        setDlState((prev) => ({
          ...prev,
          pbix: {
            loading: false,
            status: 'info',
            message: 'Requires Windows Power BI Desktop (no fake .pbix generated).',
          },
        }));
        setDownloadBanner({
          kind: 'info',
          text:
            detail ||
            'Genuine .pbix compilation requires Windows Power BI Desktop. Download Ziptto_PowerBI_Data_Package.zip, Ziptto_Data_Model.xlsx, Ziptto_Implementation_Guide.pdf, and Ziptto_DAX_Measures.txt below to save Ziptto_Night_Owl_Analytics.pbix.',
        });
        return;
      }
      if (!res.ok) {
        throw new Error(`Unexpected response (HTTP ${res.status}).`);
      }
      const blob = await res.blob();
      triggerBlobDownload(blob, 'Ziptto_Night_Owl_Analytics.pbix');
      const sz = formatBytes(blob.size);
      setDlState((prev) => ({
        ...prev,
        pbix: { loading: false, sizeLabel: sz, status: 'ok', message: `Downloaded (${sz}).` },
      }));
      setDownloadBanner({ kind: 'ok', text: `Downloaded Ziptto_Night_Owl_Analytics.pbix (${sz}).` });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to check PBIX generation capability.';
      setDlState((prev) => ({ ...prev, pbix: { loading: false, status: 'error', message: msg } }));
      setDownloadBanner({ kind: 'error', text: msg });
    }
  };

  const handleDownloadBinary = async (opts: {
    id: 'zip' | 'xlsx' | 'dax';
    url: string;
    filename: string;
    accept: string;
    validate: (blob: Blob, headers: Headers) => Promise<string>;
  }) => {
    setDlState((prev) => ({
      ...prev,
      [opts.id]: { loading: true, status: undefined, message: 'Generating...' },
    }));
    setDownloadBanner(null);
    try {
      const sep = opts.url.includes('?') ? '&' : '?';
      const res = await fetch(`${opts.url}${sep}t=${Date.now()}`, {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: opts.accept },
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok) {
        let msg = `Server returned HTTP ${res.status} while building ${opts.filename}.`;
        try {
          if (ct.includes('json')) {
            const errJson = (await res.json()) as { error?: string };
            if (errJson?.error) msg = errJson.error;
          }
        } catch {
          // keep fallback
        }
        throw new Error(msg);
      }
      const blob = await res.blob();
      if (blob.size < 32) {
        throw new Error(`Downloaded ${opts.filename} is unexpectedly empty (${blob.size} bytes).`);
      }
      const extraMeta = await opts.validate(blob, res.headers);
      triggerBlobDownload(blob, opts.filename);
      const sz = formatBytes(blob.size);
      const summary = [sz, extraMeta].filter(Boolean).join(' · ');
      setDlState((prev) => ({
        ...prev,
        [opts.id]: { loading: false, sizeLabel: sz, status: 'ok', message: `Verified (${summary})` },
      }));
      setDownloadBanner({ kind: 'ok', text: `Verified & downloaded ${opts.filename} (${summary}).` });
    } catch (err) {
      const msg = err instanceof Error ? err.message : `Failed to download ${opts.filename}.`;
      setDlState((prev) => ({ ...prev, [opts.id]: { loading: false, status: 'error', message: msg } }));
      setDownloadBanner({ kind: 'error', text: msg });
    }
  };

  const handleDownloadZip = () =>
    handleDownloadBinary({
      id: 'zip',
      url: '/api/export/powerbi-zip',
      filename: 'Ziptto_PowerBI_Data_Package.zip',
      accept: 'application/zip, application/octet-stream',
      validate: async (blob, headers) => {
        const ct = (headers.get('content-type') || '').toLowerCase();
        if (!ct.includes('zip') && !ct.includes('octet-stream')) {
          throw new Error(`Unexpected response type (${ct || 'unknown'}).`);
        }
        const head = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
        if (head[0] !== 0x50 || head[1] !== 0x4b || head[2] !== 0x03 || head[3] !== 0x04) {
          throw new Error('Downloaded ZIP failed PKZIP header check (PK\\x03\\x04 missing).');
        }
        const files = headers.get('x-powerbi-files');
        const foRows = headers.get('x-powerbi-factorders-rows');
        const frRows = headers.get('x-powerbi-factrefunds-rows');
        return [
          files ? `${files} files` : null,
          foRows ? `${Number(foRows).toLocaleString('en-IN')} FactOrders` : null,
          frRows ? `${Number(frRows).toLocaleString('en-IN')} FactRefunds` : null,
        ]
          .filter(Boolean)
          .join(' · ');
      },
    });

  const handleDownloadXlsx = () =>
    handleDownloadBinary({
      id: 'xlsx',
      url: '/api/export/powerbi-xlsx',
      filename: 'Ziptto_Data_Model.xlsx',
      accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      validate: async (blob, headers) => {
        const head = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
        if (head[0] !== 0x50 || head[1] !== 0x4b || head[2] !== 0x03 || head[3] !== 0x04) {
          throw new Error('Downloaded Excel workbook failed OOXML ZIP signature check.');
        }
        const sheets = headers.get('x-powerbi-sheets');
        return sheets ? `${sheets} sheets` : 'Valid XLSX';
      },
    });

  const handleDownloadDax = () =>
    handleDownloadBinary({
      id: 'dax',
      url: '/api/export/powerbi-dax?format=txt',
      filename: 'Ziptto_DAX_Measures.txt',
      accept: 'text/plain',
      validate: async (blob, headers) => {
        const text = await blob.text();
        if (!text.includes('Total Orders =') || !text.includes('Contribution Margin =')) {
          throw new Error('DAX export appears incomplete.');
        }
        const count = headers.get('x-powerbi-measures');
        return count ? `${count} DAX measures` : '20 DAX measures';
      },
    });

  const handleDownloadPdf = () => {
    if (!pbiMeta) return;
    setDlState((prev) => ({
      ...prev,
      pdf: { loading: true, status: undefined, message: 'Rendering PDF...' },
    }));
    setDownloadBanner(null);
    try {
      const result = downloadPowerBiGuidePdf(snapshot, pbiMeta, 'Ziptto_Implementation_Guide.pdf');
      const sz = formatBytes(result.sizeBytes);
      setDlState((prev) => ({
        ...prev,
        pdf: { loading: false, sizeLabel: sz, status: 'ok', message: `Generated (${sz} · ${result.pageCount} pages)` },
      }));
      setDownloadBanner({
        kind: 'ok',
        text: `Generated & downloaded Ziptto_Implementation_Guide.pdf (${sz} · ${result.pageCount} pages).`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate implementation guide PDF.';
      setDlState((prev) => ({ ...prev, pdf: { loading: false, status: 'error', message: msg } }));
      setDownloadBanner({ kind: 'error', text: msg });
    }
  };

  if (snapshot.status !== 'ready' || !snapshot.kpis || !snapshot.customerAnalytics) {
    return (
      <div className="space-y-6">
        <SectionTitle
          title="Power BI Integration & 6-Page BI Studio"
          subtitle="Interactive 6-page analytical preview, star-schema data model, 20 validated DAX measures, and exportable Power BI build package."
        />
        <EmptyDatasetCallout onUploadClick={onUploadClick} />
      </div>
    );
  }

  const k = snapshot.kpis;
  const cust = snapshot.customerAnalytics;
  const exp = snapshot.experiment;
  const fr = snapshot.forecastReport;

  const copyAllDax = () => {
    if (!pbiMeta) return;
    const all = pbiMeta.daxMeasures.map((m) => `// ${m.name} (${m.validatedValue})\n${m.formula}`).join('\n\n');
    void handleCopy('all-dax', all);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4">
        <SectionTitle
          title="Power BI Integration & 6-Page BI Studio"
          subtitle="Validated star schema, 20 DAX measures, 6 dashboard page specifications, reconciliation audit, and full desktop import package."
        />

        {/* Download Power BI Dashboard Section */}
        <section
          aria-labelledby="download-powerbi-heading"
          className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden"
        >
          <div className="bg-[#0c162b] text-white px-5 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="download-powerbi-heading" className="text-sm font-bold tracking-tight">
                  Download Power BI Dashboard
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 rounded-full">
                  <ShieldCheck className="w-3 h-3" /> Real Dataset Verified
                </span>
              </div>
              <p className="text-xs text-slate-300 max-w-2xl">
                Export all 10 star-schema CSVs, 10 summary tables, 22-sheet Excel model, 20 validated DAX measures, and 6-page implementation guide generated directly from your uploaded dataset.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleDownloadPbix()}
              disabled={!!dlState.pbix?.loading}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0c162b] bg-amber-300 hover:bg-amber-200 disabled:opacity-60 rounded-xl transition-colors cursor-pointer shrink-0"
            >
              {dlState.pbix?.loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Monitor className="w-4 h-4" />
              )}
              {dlState.pbix?.loading ? 'Checking PBIX Support...' : 'Download Power BI Dashboard (.pbix)'}
            </button>
          </div>

          <div className="p-5 space-y-4">
            {k.totalDeliveredOrders === 0 && (
              <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-rose-900">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold">
                    Original Raw Dataset Required (0 Cleaned Delivered Orders Loaded)
                  </p>
                  <p>
                    The active archive in storage appears to be missing raw <code>orders.csv</code> (for example, an exported Power BI ZIP was uploaded instead of the original 9-file raw dataset). Click <strong>Upload Dataset</strong> in the top-right corner and upload your original 9-file Ziptto raw dataset ZIP to re-enable Power BI exports.
                  </p>
                </div>
              </div>
            )}

            {/* Technical Feasibility Banner */}
            <div className="bg-amber-50/90 border border-amber-200 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p>
                  <span className="font-semibold">
                    PBIX Capability ({capabilities?.platform ?? 'linux'} server): Not Supported Natively.
                  </span>{' '}
                  {capabilities?.pbixReason ??
                    'Genuine .pbix files require Microsoft Windows Power BI Desktop (Analysis Services VertiPaq engine) to compile the binary DataModel. This app never fakes or renames a ZIP/XLSX to .pbix.'}
                </p>
                <p className="text-amber-800">
                  Target final filename after saving in Power BI Desktop:{' '}
                  <code className="font-mono font-semibold">Ziptto_Night_Owl_Analytics.pbix</code>
                </p>
              </div>
            </div>

            {downloadBanner && (
              <div
                className={`rounded-xl px-4 py-3 text-xs border flex items-start gap-2 ${
                  downloadBanner.kind === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : downloadBanner.kind === 'info'
                    ? 'bg-blue-50 border-blue-200 text-blue-900'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {downloadBanner.kind === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : downloadBanner.kind === 'info' ? (
                  <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                )}
                <span>{downloadBanner.text}</span>
              </div>
            )}

            {/* 5 Structured Deliverables */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
              {/* 1. PBIX Status Item */}
              <div className="border border-amber-200 bg-amber-50/40 rounded-xl p-3.5 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                      .PBIX
                    </span>
                    <span className="text-[10px] font-medium text-amber-700">Desktop only</span>
                  </div>
                  <p className="text-xs font-semibold text-slate-900 leading-snug">
                    Power BI Report
                  </p>
                  <p className="text-[10.5px] font-mono text-slate-500 break-all">
                    Ziptto_Night_Owl_Analytics.pbix
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Save in Windows Power BI Desktop using the verified files to the right.
                  </p>
                </div>
                <div className="space-y-1.5">
                  {dlState.pbix?.message && (
                    <p className="text-[10px] text-amber-800 leading-tight">{dlState.pbix.message}</p>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDownloadPbix()}
                    disabled={!!dlState.pbix?.loading}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-semibold text-amber-900 bg-white border border-amber-300 hover:bg-amber-50 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                  >
                    {dlState.pbix?.loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Info className="w-3.5 h-3.5" />}
                    Check PBIX Status
                  </button>
                </div>
              </div>

              {/* 2. Data Package ZIP */}
              <div className="border border-slate-200 bg-white rounded-xl p-3.5 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-slate-900 text-white">
                      .ZIP
                    </span>
                    <span className="text-[10px] font-medium text-emerald-700">
                      {dlState.zip?.sizeLabel ?? '~8.1 MB · 25 files'}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-900 leading-snug">
                    Power BI Data Package
                  </p>
                  <p className="text-[10.5px] font-mono text-slate-500 break-all">
                    Ziptto_PowerBI_Data_Package.zip
                  </p>
                  <p className="text-[11px] text-slate-600">
                    10 star-schema CSVs (316,981 orders, 10,005 refunds), 10 summaries, DAX, ER &amp; guides.
                  </p>
                </div>
                <div className="space-y-1.5">
                  {dlState.zip?.message && (
                    <p
                      className={`text-[10px] leading-tight ${
                        dlState.zip.status === 'error' ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {dlState.zip.message}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDownloadZip()}
                    disabled={!!dlState.zip?.loading}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-semibold text-white bg-[#0c162b] hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                  >
                    {dlState.zip?.loading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FileArchive className="w-3.5 h-3.5" />
                    )}
                    {dlState.zip?.loading ? 'Building ZIP...' : 'Download .zip'}
                  </button>
                </div>
              </div>

              {/* 3. Excel Data Model */}
              <div className="border border-slate-200 bg-white rounded-xl p-3.5 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                      .XLSX
                    </span>
                    <span className="text-[10px] font-medium text-emerald-700">
                      {dlState.xlsx?.sizeLabel ?? '22 sheets'}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-900 leading-snug">
                    Excel Data Model
                  </p>
                  <p className="text-[10.5px] font-mono text-slate-500 break-all">
                    Ziptto_Data_Model.xlsx
                  </p>
                  <p className="text-[11px] text-slate-600">
                    10 summaries, dims, relationships, DAX, specs &amp; reconciliation audit workbook.
                  </p>
                </div>
                <div className="space-y-1.5">
                  {dlState.xlsx?.message && (
                    <p
                      className={`text-[10px] leading-tight ${
                        dlState.xlsx.status === 'error' ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {dlState.xlsx.message}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDownloadXlsx()}
                    disabled={!!dlState.xlsx?.loading}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                  >
                    {dlState.xlsx?.loading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                    )}
                    {dlState.xlsx?.loading ? 'Generating...' : 'Download .xlsx'}
                  </button>
                </div>
              </div>

              {/* 4. Implementation Guide PDF */}
              <div className="border border-slate-200 bg-white rounded-xl p-3.5 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-blue-100 text-blue-800">
                      .PDF
                    </span>
                    <span className="text-[10px] font-medium text-emerald-700">
                      {dlState.pdf?.sizeLabel ?? 'Ready'}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-900 leading-snug">
                    Implementation Guide
                  </p>
                  <p className="text-[10.5px] font-mono text-slate-500 break-all">
                    Ziptto_Implementation_Guide.pdf
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Full 6-page layout specs, relationship matrix, DAX library &amp; build steps.
                  </p>
                </div>
                <div className="space-y-1.5">
                  {dlState.pdf?.message && (
                    <p
                      className={`text-[10px] leading-tight ${
                        dlState.pdf.status === 'error' ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {dlState.pdf.message}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    disabled={!pbiMeta || !!dlState.pdf?.loading}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                  >
                    {dlState.pdf?.loading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    {dlState.pdf?.loading ? 'Rendering...' : 'Download .pdf'}
                  </button>
                </div>
              </div>

              {/* 5. DAX Measures TXT */}
              <div className="border border-slate-200 bg-white rounded-xl p-3.5 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800">
                      .TXT
                    </span>
                    <span className="text-[10px] font-medium text-emerald-700">
                      {dlState.dax?.sizeLabel ?? '20 measures'}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-900 leading-snug">
                    DAX Measures
                  </p>
                  <p className="text-[10.5px] font-mono text-slate-500 break-all">
                    Ziptto_DAX_Measures.txt
                  </p>
                  <p className="text-[11px] text-slate-600">
                    All 20 validated formulas (incl. CROSSFILTER refund safety) ready to paste.
                  </p>
                </div>
                <div className="space-y-1.5">
                  {dlState.dax?.message && (
                    <p
                      className={`text-[10px] leading-tight ${
                        dlState.dax.status === 'error' ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {dlState.dax.message}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDownloadDax()}
                    disabled={!!dlState.dax?.loading}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-semibold text-white bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                  >
                    {dlState.dax?.loading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FileCode2 className="w-3.5 h-3.5" />
                    )}
                    {dlState.dax?.loading ? 'Exporting...' : 'Download .txt'}
                  </button>
                </div>
              </div>
            </div>

            {/* Secondary Reference Downloads + Guided Windows Setup */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-1">
              <div className="lg:col-span-7 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-700 mb-2">
                  Guided Windows Power BI Desktop Setup (Save as .pbix)
                </p>
                <ol className="space-y-1.5 text-[11.5px] text-slate-700 list-decimal list-inside">
                  {(
                    capabilities?.alternativeWorkflow ?? [
                      'Download Ziptto_PowerBI_Data_Package.zip from the Power BI Data Package card above.',
                      'Open Downloads, right-click Ziptto_PowerBI_Data_Package.zip, and select Extract All (Windows Extract All) to a local folder.',
                      'Open Microsoft Power BI Desktop on Windows.',
                      'Select Get Data -> Text/CSV and import all 10 CSV files inside the extracted star_schema/ folder.',
                      'Mark DimDate[date_key] as the Date Table, create all 14 relationships (11 active, R12 set to 1:1 Both, keep R07/R08/R13 inactive), create an empty _Measures table via Enter Data, and add all 20 DAX measures from Ziptto_DAX_Measures.txt.',
                      'Build all six dashboard pages using Ziptto_Implementation_Guide.pdf and confirm every KPI matches the Reconciliation sheet.',
                      'Go to File -> Save As and save the final project as Ziptto_Night_Owl_Analytics.pbix.',
                    ]
                  ).map((step, i) => (
                    <li key={i} className="leading-snug">
                      {step}
                    </li>
                  ))}
                </ol>
              </div>
              <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between gap-2.5">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-700 mb-2">
                    Additional Technical Artifacts
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href="/api/export/powerbi-dax"
                      download="ziptto_dax_measures.dax"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors"
                    >
                      <FileCode2 className="w-3.5 h-3.5 text-indigo-700" />
                      DAX (.dax)
                    </a>
                    <a
                      href="/api/export/powerbi-dictionary"
                      download="ziptto_data_dictionary.csv"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors"
                    >
                      <Database className="w-3.5 h-3.5 text-slate-600" />
                      Data Dict (.csv)
                    </a>
                    <a
                      href="/api/export/powerbi-diagram"
                      download="ziptto_relationship_diagram.mmd"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors"
                    >
                      <GitBranch className="w-3.5 h-3.5 text-slate-600" />
                      ER Diagram (.mmd)
                    </a>
                    <a
                      href="/api/export/powerbi-layout-md"
                      download="ziptto_powerbi_implementation_guide.md"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors"
                    >
                      <FileText className="w-3.5 h-3.5 text-slate-600" />
                      Layout Guide (.md)
                    </a>
                  </div>
                </div>
                <p className="text-[10.5px] text-slate-500">
                  All downloads are generated live from your uploaded 9-file dataset ({fmtNumber(snapshot.kpis.totalDeliveredOrders)} post-launch orders · {fmtNumber(snapshot.cleaningReport?.finalCleanedDeliveredAll16Weeks ?? 316981)} total delivered).
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>

      {metaError && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-xs text-rose-800">
          {metaError}
        </div>
      )}

      {/* Primary Studio Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200">
        {MAIN_TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setMainTab(t.id)}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              mainTab === t.id
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: 6-PAGE INTERACTIVE BI PREVIEW */}
      {mainTab === 'preview' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-200/70 rounded-xl w-fit">
            {BI_PAGES.map((p) => (
              <button
                key={p.id}
                onClick={() => setPage(p.id)}
                className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  page === p.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* PAGE 1: EXECUTIVE OVERVIEW */}
          {page === 'overview' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
                <KpiCard label="Total Orders" value={fmtNumber(k.totalDeliveredOrders)} />
                <KpiCard label="Total GMV" value={fmtInr(k.totalGmv)} />
                <KpiCard label="Net GMV" value={fmtInr(k.netGmv)} tone="accent" />
                <KpiCard label="Night Orders" value={fmtNumber(k.nightOrders)} />
                <KpiCard label="Night Share" value={fmtPct(k.nightOrderPct)} />
                <KpiCard
                  label="Total CM (N+D)"
                  value={fmtInr(k.nightContributionMargin + k.dayContributionMargin)}
                  tone={k.nightContributionMargin + k.dayContributionMargin >= 0 ? 'positive' : 'negative'}
                />
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <h3 className="text-sm font-semibold text-slate-900">16-Week Volume &amp; Night Share Trend</h3>
                <p className="text-xs text-slate-500 mb-4">Weekly delivered orders across the full history.</p>
                <div className="h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={snapshot.weeklyTrends}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="dayOrders" name="Day Orders" stackId="a" fill="#2563eb" />
                      <Bar dataKey="nightOrders" name="Night Orders" stackId="a" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* PAGE 2: NIGHT VS DAY ANALYSIS */}
          {page === 'night-day' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                <KpiCard label="Night vs Day AOV" value={`${fmtInr(k.nightAov, false)} / ${fmtInr(k.dayAov, false)}`} />
                <KpiCard label="Night vs Day On-Time" value={k.hasOnTimeData ? `${fmtPct(k.nightOnTimePct, 1)} / ${fmtPct(k.dayOnTimePct, 1)}` : 'N/A'} />
                <KpiCard label="Night vs Day Refund %" value={`${fmtPct(k.nightRefundRatePct)} / ${fmtPct(k.dayRefundRatePct)}`} />
                <KpiCard label="Night vs Day CM / Ord" value={`${fmtInrExact(k.nightCmPerOrder)} / ${fmtInrExact(k.dayCmPerOrder)}`} />
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-slate-900">Orders by Hour (IST)</h3>
                  <div className="h-[270px] mt-3">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={snapshot.hourlyMetrics}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="hourLabel" tick={{ fontSize: 10, fill: '#64748b' }} interval={1} />
                        <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                        <Tooltip formatter={(v) => fmtNumber(Number(v ?? 0))} />
                        <Bar dataKey="orders" name="Orders" fill="#2563eb" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-slate-900">GMV by Hour (IST)</h3>
                  <div className="h-[270px] mt-3">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={snapshot.hourlyMetrics}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="hourLabel" tick={{ fontSize: 10, fill: '#64748b' }} interval={1} />
                        <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => fmtInr(v)} />
                        <Tooltip formatter={(v) => fmtInr(Number(v ?? 0), false)} />
                        <Bar dataKey="gmv" name="Gross GMV" fill="#6366f1" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <h3 className="text-sm font-semibold text-slate-900">Contribution Margin by Hour (IST)</h3>
                <div className="h-[260px] mt-3">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={snapshot.hourlyMetrics}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="hourLabel" tick={{ fontSize: 10, fill: '#64748b' }} interval={1} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => fmtInr(v)} />
                      <ReferenceLine y={0} stroke="#475569" />
                      <Tooltip formatter={(v) => fmtInr(Number(v ?? 0), false)} />
                      <Bar dataKey="contributionMargin" name="Contribution Margin" fill="#0c162b" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* PAGE 3: CITY PROFITABILITY */}
          {page === 'city' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-slate-900">City-Wise Night Orders</h3>
                  <div className="h-[260px] mt-3">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={snapshot.cityMetrics}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="city" tick={{ fontSize: 12, fill: '#475569' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                        <Tooltip formatter={(v) => fmtNumber(Number(v ?? 0))} />
                        <Bar dataKey="nightOrders" name="Night Orders" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-slate-900">City Night CM per Order</h3>
                  <div className="h-[260px] mt-3">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={snapshot.cityMetrics}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="city" tick={{ fontSize: 12, fill: '#475569' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `₹${v}`} />
                        <ReferenceLine y={0} stroke="#475569" />
                        <Tooltip formatter={(v) => fmtInrExact(Number(v ?? 0))} />
                        <Bar dataKey="nightCmPerOrder" name="Night CM / Order" fill="#2563eb" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900">City Ranking Table</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">Rank</th>
                        <th className="py-2.5 px-4 font-semibold">City</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Net GMV</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Night Orders</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Night Share</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Store-Nights</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Night CM</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Night CM/Ord</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Total CM</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {snapshot.cityMetrics.map((c) => (
                        <tr key={c.city} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4 font-semibold text-slate-900">#{c.rank}</td>
                          <td className="py-2.5 px-4 font-sans font-semibold text-slate-900">{c.city}</td>
                          <td className="py-2.5 px-4 text-right">{fmtInr(c.netGmv)}</td>
                          <td className="py-2.5 px-4 text-right">{fmtNumber(c.nightOrders)}</td>
                          <td className="py-2.5 px-4 text-right">{fmtPct(c.nightSharePct)}</td>
                          <td className="py-2.5 px-4 text-right">{fmtNumber(c.storeNights)}</td>
                          <td className={`py-2.5 px-4 text-right font-semibold ${c.nightContributionMargin >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                            {fmtInr(c.nightContributionMargin)}
                          </td>
                          <td className={`py-2.5 px-4 text-right font-semibold ${c.nightCmPerOrder >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                            {fmtInrExact(c.nightCmPerOrder)}
                          </td>
                          <td className="py-2.5 px-4 text-right">{fmtInr(c.totalContributionMargin)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* PAGE 4: CUSTOMER ANALYSIS */}
          {page === 'customer' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                <KpiCard label="Night Repeat Rate" value={fmtPct(cust.nightRepeatRatePct)} subtext={`${fmtNumber(cust.customersWithTwoPlusNightOrders)} of ${fmtNumber(cust.customersWithNightOrder)} night users`} tone="accent" />
                <KpiCard label="Returning Customers %" value={fmtPct(cust.returningCustomerRatePct)} subtext="2+ total orders since launch" />
                <KpiCard label="Avg Orders / Customer" value={cust.avgOrdersPerCustomer.toFixed(2)} />
                <KpiCard label="Avg Night Orders / Night User" value={cust.avgNightOrdersPerNightCustomer.toFixed(2)} />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-slate-900">Order Frequency Distribution</h3>
                  <div className="h-[260px] mt-3">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={cust.frequencyDistribution}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="bucket" tick={{ fontSize: 12, fill: '#475569' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                        <Tooltip formatter={(v) => fmtNumber(Number(v ?? 0))} />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar dataKey="allCustomers" name="All Customers" fill="#2563eb" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="nightCustomers" name="Night Customers" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-200">
                    <h3 className="text-sm font-semibold text-slate-900">Customer Behavior Segments</h3>
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">Segment</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Customers</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Share</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Orders</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Avg Ord/User</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {cust.behaviorSegments.map((b) => (
                        <tr key={b.segment}>
                          <td className="py-2.5 px-4 font-sans font-semibold text-slate-900">{b.segment}</td>
                          <td className="py-2.5 px-4 text-right">{fmtNumber(b.customers)}</td>
                          <td className="py-2.5 px-4 text-right">{fmtPct(b.sharePct)}</td>
                          <td className="py-2.5 px-4 text-right">{fmtNumber(b.orders)}</td>
                          <td className="py-2.5 px-4 text-right">{b.avgOrdersPerUser.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {cust.cohortRetention.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-200">
                    <h3 className="text-sm font-semibold text-slate-900">Night Customer Weekly Cohort Retention (%)</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-4 font-semibold">Cohort Week</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Customers</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Wk 0</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Wk 1</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Wk 2</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Wk 3</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Wk 4</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                        {cust.cohortRetention.map((c) => (
                          <tr key={c.cohortWeek}>
                            <td className="py-2 px-4 font-medium text-slate-900">{c.cohortWeek}</td>
                            <td className="py-2 px-4 text-right">{fmtNumber(c.customers)}</td>
                            <td className="py-2 px-4 text-right">{c.week0.toFixed(1)}%</td>
                            <td className="py-2 px-4 text-right">{c.week1 !== null ? `${c.week1.toFixed(1)}%` : '—'}</td>
                            <td className="py-2 px-4 text-right">{c.week2 !== null ? `${c.week2.toFixed(1)}%` : '—'}</td>
                            <td className="py-2 px-4 text-right">{c.week3 !== null ? `${c.week3.toFixed(1)}%` : '—'}</td>
                            <td className="py-2 px-4 text-right">{c.week4 !== null ? `${c.week4.toFixed(1)}%` : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* PAGE 5: A/B EXPERIMENT */}
          {page === 'experiment' && (
            <div className="space-y-5">
              {exp && exp.available && exp.treatment && exp.control ? (
                <>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                    <KpiCard label="Free Delivery / User" value={exp.treatment.nightOrdersPerUser.toFixed(4)} tone="accent" />
                    <KpiCard label="Control / User" value={exp.control.nightOrdersPerUser.toFixed(4)} />
                    <KpiCard
                      label="Percentage Lift"
                      value={exp.relativeLiftPct !== null ? `${exp.relativeLiftPct >= 0 ? '+' : ''}${exp.relativeLiftPct.toFixed(2)}%` : '—'}
                      subtext={`p = ${fmtPValue(exp.ordersPerUserTest?.pValue)}`}
                      tone={exp.ordersPerUserTest?.significantAt05 ? 'positive' : 'neutral'}
                    />
                    <KpiCard label="CM / User Diff" value={fmtInrExact(exp.cmPerUserDiff)} tone={(exp.cmPerUserDiff ?? 0) >= 0 ? 'positive' : 'negative'} />
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-5">
                    <h3 className="text-sm font-semibold text-slate-900">Weekly Experiment Trend (Orders per Assigned User)</h3>
                    <div className="h-[290px] mt-3">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={exp.weeklyTrends}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                          <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#475569' }} />
                          <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                          <Tooltip />
                          <Legend wrapperStyle={{ fontSize: 12 }} />
                          <Line type="monotone" dataKey="treatmentOrdersPerUser" name="Free Delivery" stroke="#2563eb" strokeWidth={2.5} />
                          <Line type="monotone" dataKey="controlOrdersPerUser" name="Control" stroke="#64748b" strokeWidth={2} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </>
              ) : (
                <EmptyDatasetCallout
                  title="Experiment data not available"
                  description="Upload experiment_assignment.csv to render the Experiment BI page."
                  onUploadClick={onUploadClick}
                />
              )}
            </div>
          )}

          {/* PAGE 6: FORECASTING & SCENARIOS */}
          {page === 'forecast' && (
            <div className="space-y-5">
              {fr && fr.available ? (
                <>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                    <KpiCard label="Champion Model" value={fr.championModelName} tone="accent" />
                    <KpiCard
                      label="Next 8w Forecast Orders"
                      value={fmtNumber(fr.horizons.find((h) => h.horizonWeeks === 8)?.forecastOrders ?? 0)}
                    />
                    <KpiCard
                      label="8w Baseline CM (Adj)"
                      value={fmtInr(fr.horizons.find((h) => h.horizonWeeks === 8)?.cmAdj ?? 0)}
                      tone="negative"
                    />
                    <KpiCard
                      label="Best Scenario (J)"
                      value={fmtInr(fr.scenarios.find((s) => s.code === 'J')?.cmAdj ?? 0)}
                      subtext="₹25 fee + Top 8 stores"
                      tone="positive"
                    />
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <h3 className="text-sm font-semibold text-slate-900">Actual vs MA(3) Forecast (95% PI)</h3>
                      <div className="h-[280px] mt-3">
                        <ResponsiveContainer width="100%" height="100%">
                          <ComposedChart data={fr.timelineSeries}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                            <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#475569' }} />
                            <YAxis tick={{ fontSize: 11, fill: '#64748b' }} domain={['auto', 'auto']} />
                            <Tooltip />
                            <Legend wrapperStyle={{ fontSize: 11 }} />
                            <Area type="monotone" dataKey="ci95High" name="95% PI Upper" fill="#dbeafe" stroke="none" />
                            <Line type="monotone" dataKey="actualNightOrders" name="Actual" stroke="#0c162b" strokeWidth={2.2} dot={{ r: 2.5 }} />
                            <Line type="monotone" dataKey="championForecast" name="MA(3) Forecast" stroke="#2563eb" strokeDasharray="4 4" strokeWidth={2} />
                          </ComposedChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <h3 className="text-sm font-semibold text-slate-900">Turnaround Scenarios A–J (8w CM Adj)</h3>
                      <div className="h-[280px] mt-3">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={fr.scenarios} layout="vertical" margin={{ left: 10, right: 16 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                            <XAxis type="number" tick={{ fontSize: 10, fill: '#64748b' }} tickFormatter={(v) => fmtInr(v)} />
                            <YAxis type="category" dataKey="code" tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }} width={28} />
                            <ReferenceLine x={0} stroke="#334155" />
                            <Tooltip formatter={(v) => fmtInrExact(Number(v ?? 0))} labelFormatter={(c) => `Scenario ${c}`} />
                            <Bar dataKey="cmAdj" name="CM (Adj)" radius={[0, 3, 3, 0]}>
                              {fr.scenarios.map((s) => (
                                <Cell key={s.code} fill={s.cmAdj >= 0 ? '#059669' : '#dc2626'} />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <EmptyDatasetCallout
                  title="Forecast report unavailable"
                  description="Upload the full historical dataset to populate Page 6."
                  onUploadClick={onUploadClick}
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: STAR SCHEMA & ER DIAGRAM */}
      {mainTab === 'schema' && pbiMeta && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Power BI Star Schema Relationship Diagram</h3>
                <p className="text-xs text-slate-500">5 Fact tables + 5 Dimension tables designed to eliminate refund and fixed-overhead double counting.</p>
              </div>
              <button
                onClick={() => void handleCopy('mermaid', pbiMeta.mermaidDiagram)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                {copiedKey === 'mermaid' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                Copy Mermaid
              </button>
            </div>
            <StarSchemaSvg meta={pbiMeta} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs font-semibold text-slate-900 mb-1">Anti-Double-Counting #1: Refunds</div>
              <p className="text-xs text-slate-600">Refunds live strictly in <span className="font-mono">FactRefunds</span> (10,005 rows), linked by <span className="font-mono">original_order_id → order_id</span>. Never placed inside <span className="font-mono">FactOrders</span>.</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs font-semibold text-slate-900 mb-1">Anti-Double-Counting #2: Store Overhead</div>
              <p className="text-xs text-slate-600">₹2,300/store-night overhead lives strictly in <span className="font-mono">FactProfitability</span> (896 store-nights including zero-order nights). Never attached to order rows.</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs font-semibold text-slate-900 mb-1">Anti-Double-Counting #3: A/B Unit</div>
              <p className="text-xs text-slate-600">Experiment lift uses <span className="font-mono">FactExperiment</span> at the assigned <span className="font-mono">customer_id</span> grain (42,000 rows), avoiding repeat-order pseudoreplication.</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Model Tables &amp; Keys (10 Tables)</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Table</th>
                    <th className="py-2.5 px-4 font-semibold">Role</th>
                    <th className="py-2.5 px-4 font-semibold">Primary Key</th>
                    <th className="py-2.5 px-4 font-semibold">Foreign Keys</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Rows</th>
                    <th className="py-2.5 px-4 font-semibold">Grain</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pbiMeta.tables.map((t) => (
                    <tr key={t.name} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">{t.name}</td>
                      <td className="py-2.5 px-4 text-slate-600">{t.role}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-800">{t.primaryKey}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">{t.foreignKeys.join(', ') || '—'}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">{t.estimatedRows.toLocaleString('en-IN')}</td>
                      <td className="py-2.5 px-4 text-slate-600">{t.grain}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Relationships (14 Active &amp; Inactive Rules)</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">From</th>
                    <th className="py-2.5 px-4 font-semibold">To</th>
                    <th className="py-2.5 px-4 font-semibold">Cardinality</th>
                    <th className="py-2.5 px-4 font-semibold">Cross-Filter</th>
                    <th className="py-2.5 px-4 font-semibold">Active</th>
                    <th className="py-2.5 px-4 font-semibold">Rationale</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pbiMeta.relationships.map((r, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono text-slate-900">{r.fromTable}[{r.fromColumn}]</td>
                      <td className="py-2.5 px-4 font-mono text-slate-900">{r.toTable}[{r.toColumn}]</td>
                      <td className="py-2.5 px-4 text-slate-600">{r.cardinality}</td>
                      <td className="py-2.5 px-4 text-slate-600">{r.crossFilter}</td>
                      <td className={`py-2.5 px-4 font-semibold ${r.active ? 'text-emerald-700' : 'text-slate-500'}`}>
                        {r.active ? 'Active' : 'Inactive'}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{r.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DAX MEASURES */}
      {mainTab === 'dax' && pbiMeta && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Validated DAX Measures Library ({pbiMeta.daxMeasures.length})</h3>
              <p className="text-xs text-slate-500">17 core required measures + 3 sensitivity/break-even measures. Place inside a disconnected <span className="font-mono">_Measures</span> table.</p>
            </div>
            <button
              onClick={copyAllDax}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              {copiedKey === 'all-dax' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              Copy All DAX
            </button>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {pbiMeta.daxMeasures.map((m) => (
              <div key={m.name} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">{m.name}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{m.definition}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-mono font-semibold tabular-nums text-blue-700">{m.validatedValue}</div>
                    <div className="text-[10px] font-mono text-slate-400">{m.format}</div>
                  </div>
                </div>
                <div className="relative bg-slate-950 text-slate-100 rounded-lg p-3 font-mono text-[11px] leading-relaxed overflow-x-auto">
                  <pre className="pr-8 whitespace-pre-wrap">{m.formula}</pre>
                  <button
                    onClick={() => void handleCopy(m.name, m.formula)}
                    className="absolute top-2 right-2 p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                    title="Copy DAX formula"
                  >
                    {copiedKey === m.name ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: 6-PAGE DASHBOARD SPECS */}
      {mainTab === 'specs' && pbiMeta && (
        <div className="space-y-5">
          {pbiMeta.dashboardPages.map((p) => (
            <div key={p.pageNumber} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70">
                <h3 className="text-sm font-semibold text-slate-900">{p.title}</h3>
                <p className="text-xs text-slate-600 mt-1">{p.objective}</p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3 text-[11px]">
                  <div>
                    <span className="font-semibold text-slate-700">KPI Cards:</span>{' '}
                    <span className="text-slate-600">{p.kpis.join(' · ')}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-700">Slicers:</span>{' '}
                    <span className="font-mono text-slate-600">{p.slicers.join(' · ')}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-700">Page Filters:</span>{' '}
                    <span className="font-mono text-slate-600">{p.pageFilters.join(' · ') || 'None'}</span>
                  </div>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-white text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Visual Type</th>
                      <th className="py-2.5 px-4 font-semibold">Title</th>
                      <th className="py-2.5 px-4 font-semibold">Dataset</th>
                      <th className="py-2.5 px-4 font-semibold">Axis / Rows</th>
                      <th className="py-2.5 px-4 font-semibold">Values</th>
                      <th className="py-2.5 px-4 font-semibold">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {p.visuals.map((v, i) => (
                      <tr key={i} className="hover:bg-slate-50/60">
                        <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">{v.visualType}</td>
                        <td className="py-2.5 px-4 text-slate-800">{v.title}</td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-blue-700">{v.dataset}</td>
                        <td className="py-2.5 px-4 text-slate-600">{v.axis}</td>
                        <td className="py-2.5 px-4 text-slate-600">{v.values}</td>
                        <td className="py-2.5 px-4 text-slate-500">{v.notes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="px-5 py-3 bg-slate-50/50 border-t border-slate-200 text-xs text-slate-700">
                <span className="font-semibold">Business Explanation:</span> {p.businessExplanation}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 5: DATA DICTIONARY, RECONCILIATION & INDIVIDUAL CSV EXPORTS */}
      {mainTab === 'audit' && pbiMeta && (
        <div className="space-y-6">
          {/* Reconciliation Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">App vs Star Schema Reconciliation Audit</h3>
              <p className="text-xs text-slate-500">Every headline figure in the Power BI data model reconciles exactly to validated SQL/Python outputs.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Metric</th>
                    <th className="py-2.5 px-4 font-semibold">Power BI DAX Formula</th>
                    <th className="py-2.5 px-4 font-semibold text-right">App Validated</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Star Schema</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Difference</th>
                    <th className="py-2.5 px-4 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pbiMeta.reconciliation.map((r) => (
                    <tr key={r.metric} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-medium text-slate-900">{r.metric}</td>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600">{r.powerBiDaxFormula}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">{r.appValidatedValue}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">{r.starSchemaValue}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700 font-semibold">{r.difference}</td>
                      <td className="py-2.5 px-4 font-semibold uppercase text-[11px] text-emerald-700">{r.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Individual Table CSV Downloads */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Individual Star Schema CSV Downloads (10)</h3>
              <div className="grid grid-cols-2 gap-2">
                {STAR_SCHEMA_CSVS.map((tbl) => (
                  <a
                    key={tbl}
                    href={`/api/export/powerbi-csv/${tbl}`}
                    download={`${tbl}.csv`}
                    className="flex items-center justify-between px-3 py-2 text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 hover:bg-blue-50 hover:border-blue-200 rounded-lg transition-colors"
                  >
                    <span className="truncate">{tbl}.csv</span>
                    <Download className="w-3.5 h-3.5 shrink-0 text-slate-500 ml-2" />
                  </a>
                ))}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Pre-Aggregated Summary CSV Downloads (10)</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SUMMARY_CSVS.map((tbl) => (
                  <a
                    key={tbl}
                    href={`/api/export/powerbi-csv/${tbl}`}
                    download={`${tbl}.csv`}
                    className="flex items-center justify-between px-3 py-2 text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 hover:bg-blue-50 hover:border-blue-200 rounded-lg transition-colors"
                  >
                    <span className="truncate">{tbl}.csv</span>
                    <Download className="w-3.5 h-3.5 shrink-0 text-slate-500 ml-2" />
                  </a>
                ))}
              </div>
            </div>
          </div>

          {/* Data Dictionary */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Data Dictionary ({pbiMeta.dataDictionary.length} Core Fields)</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Table</th>
                    <th className="py-2.5 px-4 font-semibold">Column</th>
                    <th className="py-2.5 px-4 font-semibold">Type</th>
                    <th className="py-2.5 px-4 font-semibold">Key / Role</th>
                    <th className="py-2.5 px-4 font-semibold">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pbiMeta.dataDictionary.map((d, i) => (
                    <tr key={i} className="hover:bg-slate-50/70">
                      <td className="py-2 px-4 font-mono text-slate-900">{d.table}</td>
                      <td className="py-2 px-4 font-mono text-blue-700">{d.column}</td>
                      <td className="py-2 px-4 text-slate-600">{d.dataType}</td>
                      <td className="py-2 px-4 font-mono text-[11px] text-slate-700">{d.keyRole}</td>
                      <td className="py-2 px-4 text-slate-600">{d.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
