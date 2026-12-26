import React from 'react';
import { UploadCloud, AlertCircle, CheckCircle2, Clock } from 'lucide-react';

export function KpiCard({
  label,
  value,
  subtext,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  subtext?: string;
  tone?: 'neutral' | 'positive' | 'negative' | 'accent';
}) {
  const valColor =
    tone === 'positive'
      ? 'text-emerald-700'
      : tone === 'negative'
      ? 'text-rose-700'
      : tone === 'accent'
      ? 'text-blue-700'
      : 'text-slate-900';

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between min-h-[104px] transition-colors hover:border-slate-300">
      <div className="text-xs font-medium text-slate-500 tracking-tight">{label}</div>
      <div className={`mt-2 text-2xl font-bold font-mono tabular-nums tracking-tight ${valColor}`}>
        {value}
      </div>
      {subtext && (
        <div className="mt-1.5 text-[11px] text-slate-500 leading-snug">{subtext}</div>
      )}
    </div>
  );
}

export function SectionTitle({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">{title}</h2>
        {subtitle && <p className="text-sm text-slate-500 mt-0.5 max-w-3xl">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function EmptyDatasetCallout({
  title = 'Dataset required for live calculations',
  description = 'Upload the original Ziptto dataset ZIP archive (or individual CSV/JSON/MD files) to execute automated cleaning, unit economics, SQL evaluation, and statistical tests. Zero fabricated or sample data is displayed.',
  onUploadClick,
}: {
  title?: string;
  description?: string;
  onUploadClick: () => void;
}) {
  return (
    <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 flex flex-col items-center text-center">
      <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center mb-3">
        <UploadCloud className="w-5 h-5" />
      </div>
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      <p className="text-sm text-slate-500 mt-1.5 max-w-xl">{description}</p>
      <button
        onClick={onUploadClick}
        className="mt-4 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        Upload Dataset ZIP
      </button>
    </div>
  );
}

export function StatusText({
  status,
  label,
}: {
  status: 'passed' | 'balanced' | 'warning' | 'unresolved' | 'pending' | 'unavailable';
  label?: string;
}) {
  if (status === 'passed' || status === 'balanced') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5" />
        {label ?? (status === 'balanced' ? 'Balanced' : 'Passed')}
      </span>
    );
  }
  if (status === 'warning') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
        <AlertCircle className="w-3.5 h-3.5" />
        {label ?? 'Warning'}
      </span>
    );
  }
  if (status === 'unresolved' || status === 'unavailable') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 whitespace-nowrap">
        <AlertCircle className="w-3.5 h-3.5" />
        {label ?? 'Unresolved'}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 whitespace-nowrap">
      <Clock className="w-3.5 h-3.5" />
      {label ?? 'Pending'}
    </span>
  );
}
