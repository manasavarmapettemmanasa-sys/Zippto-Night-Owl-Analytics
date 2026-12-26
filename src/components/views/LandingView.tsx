import { ArrowRight } from 'lucide-react';
import { AnalyticsSnapshotResponse } from '../../../shared/types';
import { UploadPanel } from '../UploadPanel';

interface LandingViewProps {
  snapshot: AnalyticsSnapshotResponse;
  onUploaded: (snap: AnalyticsSnapshotResponse) => void;
  onReset: () => void;
  onNavigate: (tab: string) => void;
}

const MODULE_LINKS = [
  { id: 'executive', title: 'Executive Dashboard', desc: '10 live KPIs, dynamic filters, hourly & city economics' },
  { id: 'cleaning', title: 'Data Cleaning & Quality', desc: 'Duplicates, city spellings, UTC-to-IST conversion, refunds' },
  { id: 'sql', title: '12 SQL Business Questions', desc: 'Executable MySQL 8 queries, calculated tables & charts' },
  { id: 'economics', title: 'Unit Economics', desc: 'Actual hourly rider costs & zero-order store-night overhead' },
  { id: 'experiment', title: 'Experiment Analysis', desc: 'User-level lift, Welch t-test, balance checks & novelty decay' },
  { id: 'bi', title: 'BI Studio (5 Pages)', desc: 'Overview, Night vs Day, City, Customer & Experiment views' },
  { id: 'ai', title: 'Ask Ziptto AI', desc: 'Grounded Gemini assistant over calculated dataset metrics' },
  { id: 'cfo', title: 'CFO Report & PDF', desc: 'One-page decision brief with downloadable PDF export' },
  { id: 'judgement', title: 'AI Judgement Report', desc: 'Audit of AI assistance, corrections & human verification' },
  { id: 'forecast', title: 'Forecast & Data Explorer', desc: '4-week projection, paginated orders & CSV/Excel exports' },
];

export function LandingView({ snapshot, onUploaded, onReset, onNavigate }: LandingViewProps) {
  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="relative rounded-2xl overflow-hidden bg-navy-900 text-white min-h-[270px] flex items-end">
        <img
          src="/src/assets/images/night_city_logistics_1797963412034.jpg"
          alt="Aerial midnight metropolitan delivery grid"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-950 via-navy-950/75 to-navy-950/35" />
        <div className="relative z-10 p-8 md:p-10 max-w-3xl">
          <div className="text-xs font-medium text-indigo-300 tracking-wide">
            Ziptto Quick Commerce · Post-Launch Profitability Audit · 28 Sep 2026 IST Onwards
          </div>
          <h1 className="mt-2.5 text-3xl md:text-4xl font-extrabold tracking-tight text-white">
            ZIPTTO NIGHT OWL ANALYTICS
          </h1>
          <p className="mt-2 text-lg font-medium text-slate-200">
            Are Late-Night Orders Making or Losing Money?
          </p>
          <p className="mt-3 text-sm text-slate-300 leading-relaxed max-w-2xl">
            Eight weeks after launching midnight-to-4 AM delivery across four cities and waiving delivery
            fees for 50% of users, this platform audits the raw 340,000-row dataset, isolates true unit
            economics including zero-order store-nights, and quantifies whether Growth&apos;s repeat-habit
            thesis offsets fixed cash burn.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              onClick={() => onNavigate(snapshot.status === 'ready' ? 'executive' : 'sql')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {snapshot.status === 'ready' ? 'Open Executive Dashboard' : 'Inspect 12 SQL Templates'}
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => onNavigate('cfo')}
              className="px-5 py-2.5 text-sm font-medium text-white bg-white/10 hover:bg-white/20 border border-white/20 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              View CFO Report
            </button>
          </div>
        </div>
      </section>

      {/* Integrity Notice */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-semibold text-blue-700">Zero Mock Data Policy</div>
          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
            Every KPI, SQL result, statistical test, and forecast is calculated live on the Node.js
            backend directly from the original uploaded dataset files.
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-semibold text-indigo-700">Night &amp; Cost Definitions</div>
          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
            Night equals <span className="font-mono text-slate-800">00:00–04:00 IST</span> after
            UTC conversion. Fixed night store-night costs include zero-order nights attributed by city.
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-semibold text-slate-700">Dataset Scale Ready</div>
          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
            Streaming two-pass CSV parser handles 340,000+ raw order rows server-side without ever
            loading the full raw file into the browser.
          </p>
        </div>
      </section>

      {/* Real Dataset Upload & 9-File Inventory */}
      <section id="dataset-upload">
        <div className="mb-4">
          <h2 className="text-lg font-bold text-slate-900">Dataset Manager</h2>
          <p className="text-sm text-slate-500">
            Upload the original Ziptto dataset ZIP file or individual CSV, JSON, and Markdown files to power all modules.
          </p>
        </div>
        <UploadPanel snapshot={snapshot} onUploaded={onUploaded} onReset={onReset} />
      </section>

      {/* Analytical Modules Grid */}
      <section>
        <div className="mb-4">
          <h2 className="text-lg font-bold text-slate-900">Analytical Modules</h2>
          <p className="text-sm text-slate-500">Jump directly into any section of the business evaluation.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {MODULE_LINKS.map((m, i) => (
            <button
              key={m.id}
              onClick={() => onNavigate(m.id)}
              className="text-left bg-white border border-slate-200 hover:border-blue-400 rounded-xl p-4 transition-colors flex flex-col justify-between cursor-pointer"
            >
              <div>
                <div className="text-[11px] font-mono text-slate-400">{String(i + 1).padStart(2, '0')}</div>
                <div className="mt-1 text-sm font-semibold text-slate-900">{m.title}</div>
                <p className="mt-1 text-xs text-slate-500 leading-relaxed">{m.desc}</p>
              </div>
              <div className="mt-3 text-xs font-medium text-blue-600 inline-flex items-center gap-1">
                Open <ArrowRight className="w-3 h-3" />
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
