import { useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  BarChart,
  Bar,
  ReferenceLine,
  Cell,
  ComposedChart,
  ErrorBar,
} from 'recharts';
import { Download, FileCode2, FileJson, FileSpreadsheet, FileText } from 'lucide-react';
import { AnalyticsSnapshotResponse } from '../../../shared/types';
import { fmtInrExact, fmtNumber, fmtPct, fmtPValue } from '../../utils/format';
import { downloadExperimentPdfReport } from '../../utils/pdfReport';
import { EmptyDatasetCallout, KpiCard, SectionTitle, StatusText } from '../UiPrimitives';

interface Props {
  snapshot: AnalyticsSnapshotResponse;
  onUploadClick: () => void;
}

function buildQueryFromFilters(f: AnalyticsSnapshotResponse['filtersApplied']): string {
  const p = new URLSearchParams();
  if (f.city && f.city !== 'all') p.set('city', f.city);
  if (f.week && f.week !== 'all') p.set('week', f.week);
  if (f.dateFrom) p.set('dateFrom', f.dateFrom);
  if (f.dateTo) p.set('dateTo', f.dateTo);
  const s = p.toString();
  return s ? `?${s}` : '';
}

function signed(n: number, digits = 2): string {
  return `${n >= 0 ? '+' : ''}${n.toFixed(digits)}`;
}

export function ExperimentView({ snapshot, onUploadClick }: Props) {
  const [ciTab, setCiTab] = useState<'inr' | 'rate' | 'opu'>('inr');
  const r = snapshot.experimentReport;
  const qs = buildQueryFromFilters(snapshot.filtersApplied);

  if (snapshot.status !== 'ready' || !r || !r.available) {
    return (
      <div className="space-y-6">
        <SectionTitle
          title="A/B Experiment Analysis & Statistical Validation"
          subtitle="Customer-level randomized controlled experiment comparing Free Delivery vs Control since launch (28 Sep 2026 00:00 IST)."
        />
        <EmptyDatasetCallout
          title={snapshot.status === 'ready' ? 'experiment_assignment.csv missing' : 'Dataset required for experiment evaluation'}
          description="Upload experiment_assignment.csv with customer IDs and group assignments to run Welch's t-tests, two-proportion z-tests, power/MDE, randomisation balance, novelty decay, and financial impact."
          onUploadClick={onUploadClick}
        />
      </div>
    );
  }

  const t = r.treatment;
  const c = r.control;
  const fi = r.financialImpact;
  const opuRow = r.statisticalTests[0];
  const convRow = r.statisticalTests[1];
  const repRow = r.statisticalTests[2];
  const cmRow = r.statisticalTests[5];

  // Chart 1: Treatment vs Control Comparison (INR per assigned user)
  const tcComparisonData = [
    { metric: 'GMV / User', Treatment: t.gmvPerAssignedUser, Control: c.gmvPerAssignedUser },
    { metric: 'Net Rev / User (Adj)', Treatment: t.netRevenuePerUserAdj, Control: c.netRevenuePerUserAdj },
    { metric: 'Variable CM / User', Treatment: t.cmPerAssignedUserAdj, Control: c.cmPerAssignedUserAdj },
  ];

  // Chart 7: Statistical 95% CI Visualisation (native scale by family)
  const ciRowsFiltered = r.statisticalTests.filter((st) => {
    if (ciTab === 'inr') return st.ci95Unit === '₹/user';
    if (ciTab === 'rate') return st.ci95Unit === 'pp';
    return st.ci95Unit === 'ord/user';
  });
  const ciChartData = ciRowsFiltered.map((st) => {
    const mid = (st.ci95Low + st.ci95High) / 2;
    const halfWidth = Math.max(0, (st.ci95High - st.ci95Low) / 2);
    return {
      metric: st.metric.replace(' (≥1 Order)', '').replace(' (≥2 Ord)', '').replace(' (Adj, ₹)', '').replace(' (₹)', ''),
      estimate: st.diffNumeric,
      mid,
      error: [halfWidth, halfWidth] as [number, number],
      ciLow: st.ci95Low,
      ciHigh: st.ci95High,
      unit: st.ci95Unit,
      significant: st.significantAt05,
    };
  });

  // Chart 8: Financial Impact Waterfall Bridge (floating stacked bars)
  let running = 0;
  const waterfallData = fi.waterfall.map((w) => {
    if (w.kind === 'net') {
      return {
        step: w.step,
        base: Math.min(0, w.value),
        delta: Math.abs(w.value),
        signedValue: w.value,
        fill: w.value >= 0 ? '#059669' : '#be123c',
      };
    }
    const start = running;
    running += w.value;
    const low = Math.min(start, running);
    return {
      step: w.step,
      base: low,
      delta: Math.abs(w.value),
      signedValue: w.value,
      fill: w.value >= 0 ? '#10b981' : '#e11d48',
    };
  });

  const exportBtnClass =
    'inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer';

  return (
    <div className="space-y-6">
      {/* Header & Exports */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <SectionTitle
          title="A/B Experiment Analysis & Statistical Validation"
          subtitle={`Unit: ${r.unitOfAnalysis} · Window: ${r.dateFrom ?? 'N/A'} to ${r.dateTo ?? 'N/A'} (${r.weeksObserved} wks) · Variable CM excludes shared fixed store-night overhead.`}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => downloadExperimentPdfReport(snapshot)} className={exportBtnClass}>
            <FileText className="w-3.5 h-3.5 text-rose-600" />
            PDF
          </button>
          <a href={`/api/export/experiment-xlsx${qs}`} className={exportBtnClass}>
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            Excel
          </a>
          <a href={`/api/export/experiment-csv${qs}`} className={exportBtnClass}>
            <Download className="w-3.5 h-3.5 text-blue-600" />
            CSV
          </a>
          <a href={`/api/export/experiment-json${qs}`} className={exportBtnClass}>
            <FileJson className="w-3.5 h-3.5 text-indigo-600" />
            JSON
          </a>
          <a href={`/api/export/experiment-sql${qs}`} className={exportBtnClass}>
            <FileCode2 className="w-3.5 h-3.5 text-slate-600" />
            SQL
          </a>
          <a href={`/api/export/experiment-md${qs}`} className={exportBtnClass}>
            <FileText className="w-3.5 h-3.5 text-amber-600" />
            Methodology
          </a>
        </div>
      </div>

      {/* Separated Growth vs Financial Verdict */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-semibold uppercase tracking-wide text-blue-700">
            Growth Impact Verdict
          </div>
          <p className="mt-1.5 text-sm text-slate-800 leading-relaxed">{r.recommendations.growthVerdict}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className={`text-xs font-semibold uppercase tracking-wide ${fi.netIncrementalCmAdj >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
            Financial Impact Verdict
          </div>
          <p className="mt-1.5 text-sm text-slate-800 leading-relaxed">{r.recommendations.financialVerdict}</p>
        </div>
      </div>

      {/* Decision Strip */}
      <div className="bg-slate-900 text-white rounded-xl px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">CFO Recommendation</div>
          <div className="text-base font-semibold mt-0.5">{r.recommendations.decisionTitle}</div>
          <p className="text-xs text-slate-300 mt-1">{r.recommendations.summary}</p>
        </div>
        <div className="shrink-0 text-right font-mono tabular-nums">
          <div className="text-[11px] text-slate-400">Net Incremental Var. CM</div>
          <div className={`text-xl font-bold ${fi.netIncrementalCmAdj >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {fmtInrExact(fi.netIncrementalCmAdj)}
          </div>
          <div className="text-[11px] text-slate-400">Normalized to {fmtNumber(fi.normalizedArmSize)} users</div>
        </div>
      </div>

      {/* 4 Headline KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard
          label="Orders / User Lift"
          value={`${signed(r.headline.relativeLiftPct, 2)}%`}
          subtext={`${t.nightOrdersPerUser.toFixed(4)} vs ${c.nightOrdersPerUser.toFixed(4)} · p = ${fmtPValue(opuRow?.pValue)}`}
          tone={opuRow?.significantAt05 && r.headline.relativeLiftPct > 0 ? 'accent' : 'neutral'}
        />
        <KpiCard
          label="Conversion Rate Diff"
          value={`${signed(r.headline.conversionLiftPctPts, 2)} pp`}
          subtext={`${fmtPct(t.conversionRatePct)} vs ${fmtPct(c.conversionRatePct)} · p = ${fmtPValue(convRow?.pValue)}`}
          tone={convRow?.significantAt05 ? 'positive' : 'neutral'}
        />
        <KpiCard
          label="Repeat Rate (Converters)"
          value={`${signed(r.headline.repeatRateLiftPctPts, 2)} pp`}
          subtext={`${fmtPct(t.repeatRateAmongConvertersPct)} vs ${fmtPct(c.repeatRateAmongConvertersPct)} · p = ${fmtPValue(repRow?.pValue)}`}
          tone={repRow?.significantAt05 ? 'positive' : 'neutral'}
        />
        <KpiCard
          label="Variable CM / User Diff"
          value={fmtInrExact(r.headline.cmPerUserDiffAdj)}
          subtext={`${fmtInrExact(t.cmPerAssignedUserAdj)} vs ${fmtInrExact(c.cmPerAssignedUserAdj)} · p = ${fmtPValue(cmRow?.pValue)}`}
          tone={r.headline.cmPerUserDiffAdj >= 0 ? 'positive' : 'negative'}
        />
      </div>

      {/* Chart Row 1: Chart 1 (T vs C) & Chart 2 (Order Lift %) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">1. Treatment vs Control — Per Assigned User (₹)</h3>
          <p className="text-xs text-slate-500 mb-4">Higher GMV/user does not translate to higher Net Revenue or CM once fees are waived.</p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={tcComparisonData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="metric" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `₹${v}`} />
                <Tooltip formatter={(v) => fmtInrExact(Number(v ?? 0))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Treatment" name="Free Delivery" fill="#2563eb" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Control" name="Control" fill="#64748b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">2. Weekly Order Lift % (Novelty Decay)</h3>
          <p className="text-xs text-slate-500 mb-4">
            Lift dropped from {signed(r.novelty.week1LiftPct, 2)}% (W1) to {signed(r.novelty.finalWeekLiftPct, 2)}% (W{r.weeksObserved}).
          </p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={r.weekly}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `${v}%`} />
                <ReferenceLine y={0} stroke="#64748b" />
                <Tooltip formatter={(v) => `${Number(v ?? 0).toFixed(2)}%`} />
                <Bar dataKey="liftPct" name="Relative Lift (%)" radius={[4, 4, 0, 0]}>
                  {r.weekly.map((w) => (
                    <Cell key={w.week} fill={w.liftPct >= 0 ? '#7c3aed' : '#e11d48'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Chart Row 2: Chart 3 (Conversion Rate %) & Chart 4 (Weekly Orders/User) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">3. Weekly Night Conversion Rate (%)</h3>
          <p className="text-xs text-slate-500 mb-4">Share of assigned customers placing at least one night order each week.</p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={r.weekly}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `${v}%`} domain={['auto', 'auto']} />
                <Tooltip formatter={(v) => `${Number(v ?? 0).toFixed(2)}%`} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="treatmentConvPct" name="Free Delivery" stroke="#2563eb" strokeWidth={2.2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="controlConvPct" name="Control" stroke="#64748b" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">4. Weekly Orders per Assigned User</h3>
          <p className="text-xs text-slate-500 mb-4">Treatment converges toward Control over the 8-week post-launch period.</p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={r.weekly}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} domain={['auto', 'auto']} />
                <Tooltip formatter={(v) => Number(v ?? 0).toFixed(4)} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="treatmentOrdersPerUser" name="Free Delivery" stroke="#2563eb" strokeWidth={2.2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="controlOrdersPerUser" name="Control" stroke="#64748b" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Chart Row 3: Chart 5 (Net Rev/User) & Chart 6 (CM/User) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">5. Weekly Net Revenue per Assigned User (₹)</h3>
          <p className="text-xs text-slate-500 mb-4">Refund-adjusted goods margin plus observed delivery fee collected per user.</p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={r.weekly}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `₹${v}`} />
                <Tooltip formatter={(v) => fmtInrExact(Number(v ?? 0))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="treatmentNrPerUser" name="Free Delivery" stroke="#2563eb" strokeWidth={2.2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="controlNrPerUser" name="Control" stroke="#64748b" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">6. Weekly Variable CM per Assigned User (₹)</h3>
          <p className="text-xs text-slate-500 mb-4">Control consistently outperformed Free Delivery every single week.</p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={r.weekly}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `₹${v}`} />
                <Tooltip formatter={(v) => fmtInrExact(Number(v ?? 0))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="treatmentCmPerUser" name="Free Delivery" stroke="#e11d48" strokeWidth={2.2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="controlCmPerUser" name="Control" stroke="#059669" strokeWidth={2.2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Chart Row 4: Chart 7 (95% CI Plot) & Chart 8 (Financial Impact Waterfall) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">7. Statistical 95% Confidence Intervals</h3>
              <p className="text-xs text-slate-500">Intervals crossing zero (dashed line) are not statistically significant.</p>
            </div>
            <div className="inline-flex border border-slate-200 rounded-lg p-0.5 bg-slate-50 shrink-0">
              {(
                [
                  { id: 'inr', label: '₹/user' },
                  { id: 'rate', label: 'Rates (pp)' },
                  { id: 'opu', label: 'Orders/u' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCiTab(opt.id)}
                  className={`px-2 py-1 text-[11px] font-medium rounded-md cursor-pointer transition-colors ${
                    ciTab === opt.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={ciChartData} layout="vertical" margin={{ left: 10, right: 24, top: 8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  domain={['auto', 'auto']}
                  tickFormatter={(v) => (ciTab === 'inr' ? `₹${v}` : ciTab === 'rate' ? `${v}pp` : `${v}`)}
                />
                <YAxis type="category" dataKey="metric" width={140} tick={{ fontSize: 11, fill: '#334155' }} />
                <ReferenceLine x={0} stroke="#0f172a" strokeDasharray="4 4" />
                <Tooltip
                  formatter={(_v, _name, item) => {
                    const p = item?.payload;
                    if (!p) return '';
                    return `${p.estimate} [${p.ciLow}, ${p.ciHigh}] ${p.unit}`;
                  }}
                />
                <Bar dataKey="mid" barSize={14} radius={[3, 3, 3, 3]}>
                  {ciChartData.map((d) => (
                    <Cell key={d.metric} fill={d.significant ? (d.estimate >= 0 ? '#2563eb' : '#e11d48') : '#94a3b8'} />
                  ))}
                  <ErrorBar dataKey="error" width={6} strokeWidth={2} stroke="#0f172a" direction="x" />
                </Bar>
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">8. Financial Impact Waterfall (₹, Normalized)</h3>
          <p className="text-xs text-slate-500 mb-4">
            Scaled to {fmtNumber(fi.normalizedArmSize)} users. Requires +{fi.breakEvenLiftPctNeeded?.toFixed(1) ?? 'N/A'}% lift to break even (observed +{r.headline.relativeLiftPct.toFixed(2)}%).
          </p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={waterfallData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="step" tick={{ fontSize: 10, fill: '#475569' }} interval={0} angle={-10} height={46} textAnchor="end" />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `₹${(Number(v) / 100000).toFixed(1)}L`} />
                <ReferenceLine y={0} stroke="#0f172a" />
                <Tooltip
                  formatter={(_v, name, item) => {
                    if (name === 'base') return null;
                    return [fmtInrExact(item?.payload?.signedValue ?? 0), 'Impact'];
                  }}
                />
                <Bar dataKey="base" stackId="wf" fill="transparent" legendType="none" />
                <Bar dataKey="delta" stackId="wf" name="Impact (₹)" radius={[3, 3, 0, 0]}>
                  {waterfallData.map((w) => (
                    <Cell key={w.step} fill={w.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Novelty Effect Assessment Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Novelty Decay &amp; Duration Assessment</h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">{r.novelty.assessment}</p>
          </div>
          <div className="shrink-0">
            <StatusText
              status={r.novelty.sufficientDurationForLongTerm ? 'passed' : 'warning'}
              label={r.novelty.sufficientDurationForLongTerm ? 'Sufficient duration' : '8 wks NOT sufficient'}
            />
          </div>
        </div>
      </div>

      {/* Core Experiment Metrics Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Core Experiment Metrics (Treatment vs Control)</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Metric</th>
                <th className="py-2.5 px-4 font-semibold text-right">Free Delivery (T)</th>
                <th className="py-2.5 px-4 font-semibold text-right">Control (C)</th>
                <th className="py-2.5 px-4 font-semibold text-right">Diff / Lift</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {[
                ['Assigned Customers', fmtNumber(t.assignedUsers), fmtNumber(c.assignedUsers), `${signed(t.assignedUsers - c.assignedUsers, 0)}`],
                ['Converting Users (≥1 Night Ord)', fmtNumber(t.convertingUsers), fmtNumber(c.convertingUsers), `${signed(t.convertingUsers - c.convertingUsers, 0)}`],
                ['Conversion Rate (%)', fmtPct(t.conversionRatePct), fmtPct(c.conversionRatePct), `${signed(r.headline.conversionLiftPctPts, 2)} pp`],
                ['Repeat Night Users (≥2 Ord)', fmtNumber(t.repeatNightUsers), fmtNumber(c.repeatNightUsers), `${signed(t.repeatNightUsers - c.repeatNightUsers, 0)}`],
                ['Repeat Rate Among Converters (%)', fmtPct(t.repeatRateAmongConvertersPct), fmtPct(c.repeatRateAmongConvertersPct), `${signed(r.headline.repeatRateLiftPctPts, 2)} pp`],
                ['Night Orders', fmtNumber(t.nightOrders), fmtNumber(c.nightOrders), `${signed(t.nightOrders - c.nightOrders, 0)}`],
                ['Night Orders / Assigned User', t.nightOrdersPerUser.toFixed(4), c.nightOrdersPerUser.toFixed(4), `${signed(r.headline.absoluteLiftOpu, 4)} (${signed(r.headline.relativeLiftPct, 2)}%)`],
                ['Avg Orders / Converter', t.avgOrdersPerConverter.toFixed(2), c.avgOrdersPerConverter.toFixed(2), signed(t.avgOrdersPerConverter - c.avgOrdersPerConverter, 2)],
                ['Day Orders / Assigned User', t.dayOrdersPerUser.toFixed(4), c.dayOrdersPerUser.toFixed(4), signed(t.dayOrdersPerUser - c.dayOrdersPerUser, 4)],
                ['Night GMV', fmtInrExact(t.nightGmv), fmtInrExact(c.nightGmv), fmtInrExact(t.nightGmv - c.nightGmv)],
                ['GMV / Assigned User', fmtInrExact(t.gmvPerAssignedUser), fmtInrExact(c.gmvPerAssignedUser), fmtInrExact(r.headline.gmvPerUserDiff)],
                ['Night AOV', fmtInrExact(t.nightAov), fmtInrExact(c.nightAov), fmtInrExact(r.headline.aovDiff)],
                ['Discounts', fmtInrExact(t.discounts), fmtInrExact(c.discounts), fmtInrExact(t.discounts - c.discounts)],
                ['Delivery Fees Collected', fmtInrExact(t.deliveryFeesCollected), fmtInrExact(c.deliveryFeesCollected), fmtInrExact(t.deliveryFeesCollected - c.deliveryFeesCollected)],
                ['Refunds GMV (Linked -R)', fmtInrExact(t.refundsGmv), fmtInrExact(c.refundsGmv), fmtInrExact(t.refundsGmv - c.refundsGmv)],
                ['Refund Rate (%)', fmtPct(t.refundRatePct), fmtPct(c.refundRatePct), `${signed(r.headline.refundRateDiffPctPts, 2)} pp`],
                ['Net Revenue / User (Refund-Adj)', fmtInrExact(t.netRevenuePerUserAdj), fmtInrExact(c.netRevenuePerUserAdj), fmtInrExact(r.headline.nrPerUserDiff)],
                ['Rider Cost', fmtInrExact(t.riderCost), fmtInrExact(c.riderCost), fmtInrExact(t.riderCost - c.riderCost)],
                ['Packaging Cost (₹7/ord)', fmtInrExact(t.packagingCost), fmtInrExact(c.packagingCost), fmtInrExact(t.packagingCost - c.packagingCost)],
                ['Variable CM / User (Refund-Adj)', fmtInrExact(t.cmPerAssignedUserAdj), fmtInrExact(c.cmPerAssignedUserAdj), fmtInrExact(r.headline.cmPerUserDiffAdj)],
                ['Variable CM / Order (Refund-Adj)', fmtInrExact(t.cmPerOrderAdj), fmtInrExact(c.cmPerOrderAdj), fmtInrExact(t.cmPerOrderAdj - c.cmPerOrderAdj)],
                ['Variable CM / User (Literal cost_sheet)', fmtInrExact(t.cmPerAssignedUserLiteral), fmtInrExact(c.cmPerAssignedUserLiteral), fmtInrExact(r.headline.cmPerUserDiffLiteral)],
              ].map(([label, tv, cv, dv]) => (
                <tr key={label} className="hover:bg-slate-50/70">
                  <td className="py-2 px-4 font-sans font-medium text-slate-800">{label}</td>
                  <td className="py-2 px-4 text-right text-slate-900">{tv}</td>
                  <td className="py-2 px-4 text-right text-slate-700">{cv}</td>
                  <td className="py-2 px-4 text-right font-semibold text-slate-900">{dv}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Statistical Tests Table (with Effect Size, Power & MDE) */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Statistical Hypothesis Tests, Effect Size, Power &amp; MDE</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Metric</th>
                <th className="py-2.5 px-3 font-semibold">Test</th>
                <th className="py-2.5 px-3 font-semibold text-right">Diff</th>
                <th className="py-2.5 px-3 font-semibold text-right">Statistic</th>
                <th className="py-2.5 px-3 font-semibold text-right">p-value</th>
                <th className="py-2.5 px-3 font-semibold text-right">95% CI</th>
                <th className="py-2.5 px-3 font-semibold text-right">Effect Size</th>
                <th className="py-2.5 px-3 font-semibold text-right">Power</th>
                <th className="py-2.5 px-3 font-semibold text-right">MDE (80%)</th>
                <th className="py-2.5 px-3 font-semibold">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {r.statisticalTests.map((st) => (
                <tr key={st.metric} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3 font-medium text-slate-900">
                    <div>{st.metric}</div>
                    <div className="text-[10.5px] font-normal text-slate-500 mt-0.5">{st.interpretation}</div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">{st.testName}</td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-right font-semibold text-slate-900">{st.diffLabel}</td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-700">{st.statisticLabel}</td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-right">{fmtPValue(st.pValue)}</td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-right">[{st.ci95Low}, {st.ci95High}] {st.ci95Unit}</td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-right">{st.effectSizeLabel}</td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-right">{st.achievedPowerPct.toFixed(1)}%</td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-right">{st.mdeLabel}</td>
                  <td className="py-2.5 px-3">
                    <StatusText status={st.significantAt05 ? 'passed' : 'warning'} label={st.significantAt05 ? 'Significant' : 'Not sig.'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Financial Impact Reconciliation Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Financial Impact of Free Delivery (Normalized to {fmtNumber(fi.normalizedArmSize)} Treatment Users)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Line Item</th>
                <th className="py-2.5 px-4 font-semibold text-right">Value</th>
                <th className="py-2.5 px-4 font-semibold">Explanation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[
                ['Expected Control Orders (Normalized)', fi.expectedControlOrdersNormalized.toFixed(1), 'Control orders/user scaled to Treatment arm size'],
                ['Actual Treatment Orders', fmtNumber(fi.actualTreatmentOrders), 'Observed post-launch delivered night orders in Treatment'],
                ['Incremental Orders Generated', `+${fi.incrementalOrders.toFixed(1)}`, 'Actual Treatment minus normalized Control baseline'],
                ['Control Delivery Fees Collected (Actual)', fmtInrExact(fi.controlFeesCollectedActual), `₹${fi.controlFeePerOrder.toFixed(2)} per order across Control`],
                ['Fees Waived — All Treatment Orders', fmtInrExact(fi.feesWaivedAllTreatmentOrders), 'Total nominal fee waived on every Treatment order'],
                ['Baseline Fee Loss (Expected Baseline Orders)', fmtInrExact(-fi.feesWaivedBaselineOrdersOnly), 'Immediate revenue loss on orders that would have happened anyway'],
                ['Incremental GMV', fmtInrExact(fi.incrementalGmv), 'Gross merchandise value lift attributable to free delivery'],
                ['Incremental Goods Margin (Net of Disc & Refund Adj)', fmtInrExact(fi.incrementalGoodsMarginNetOfDiscRef), '22% gross margin gained on incremental net basket'],
                ['Incremental Rider Cost', fmtInrExact(-fi.incrementalRiderCost), 'Extra rider payout for incremental night orders'],
                ['Incremental Packaging Cost', fmtInrExact(-fi.incrementalPackagingCost), '₹7 packaging per incremental night order'],
                ['Incremental Refund GMV', fmtInrExact(fi.incrementalRefundGmv), 'Higher order volume brings proportional refunds'],
                ['CM Gain From Incremental Orders (Ex-Fee)', fmtInrExact(fi.cmGainFromIncrementalOrdersExFee), 'Contribution earned on incremental orders alone'],
                ['Net Incremental Variable CM (Refund-Adj)', fmtInrExact(fi.netIncrementalCmAdj), 'Exact bottom-line delta (equals waterfall net)'],
                ['Net Incremental Variable CM (Literal cost_sheet)', fmtInrExact(fi.netIncrementalCmLiteral), 'Sensitivity excluding refund deduction from goods margin'],
                ['Break-Even Incremental Orders Needed', fi.breakEvenIncrementalOrdersNeeded !== null ? `${fi.breakEvenIncrementalOrdersNeeded.toFixed(1)} (+${fi.breakEvenLiftPctNeeded?.toFixed(2)}% lift)` : 'N/A', 'Nearly 5× the observed +14.85% lift'],
              ].map(([k, v, note]) => (
                <tr key={k} className="hover:bg-slate-50/70">
                  <td className="py-2 px-4 font-medium text-slate-900">{k}</td>
                  <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">{v}</td>
                  <td className="py-2 px-4 text-slate-500">{note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* City Breakdown & Pre-Launch Segments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">City-Level Experiment Breakdown</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3 font-semibold">City</th>
                  <th className="py-2 px-3 font-semibold text-right">T / C Users</th>
                  <th className="py-2 px-3 font-semibold text-right">T / C OPU</th>
                  <th className="py-2 px-3 font-semibold text-right">Lift %</th>
                  <th className="py-2 px-3 font-semibold text-right">CM/U Diff</th>
                  <th className="py-2 px-3 font-semibold text-right">p-val</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {r.cityBreakdown.map((row) => (
                  <tr key={row.segment}>
                    <td className="py-2 px-3 font-sans font-medium text-slate-900">{row.segment}</td>
                    <td className="py-2 px-3 text-right text-slate-600">{fmtNumber(row.treatmentUsers)} / {fmtNumber(row.controlUsers)}</td>
                    <td className="py-2 px-3 text-right">{row.treatmentOpu.toFixed(3)} / {row.controlOpu.toFixed(3)}</td>
                    <td className="py-2 px-3 text-right font-semibold text-blue-700">{signed(row.relativeLiftPct, 2)}%</td>
                    <td className={`py-2 px-3 text-right font-semibold ${row.cmPerUserDiff >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{fmtInrExact(row.cmPerUserDiff)}</td>
                    <td className="py-2 px-3 text-right">{fmtPValue(row.opuPValue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Pre-Launch Order Frequency Segments</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3 font-semibold">Segment</th>
                  <th className="py-2 px-3 font-semibold text-right">T / C Users</th>
                  <th className="py-2 px-3 font-semibold text-right">T / C OPU</th>
                  <th className="py-2 px-3 font-semibold text-right">Lift %</th>
                  <th className="py-2 px-3 font-semibold text-right">CM/U Diff</th>
                  <th className="py-2 px-3 font-semibold text-right">p-val</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {r.preLaunchSegments.map((row) => (
                  <tr key={row.segment}>
                    <td className="py-2 px-3 font-sans font-medium text-slate-900">{row.segment}</td>
                    <td className="py-2 px-3 text-right text-slate-600">{fmtNumber(row.treatmentUsers)} / {fmtNumber(row.controlUsers)}</td>
                    <td className="py-2 px-3 text-right">{row.treatmentOpu.toFixed(3)} / {row.controlOpu.toFixed(3)}</td>
                    <td className="py-2 px-3 text-right font-semibold text-blue-700">{signed(row.relativeLiftPct, 2)}%</td>
                    <td className={`py-2 px-3 text-right font-semibold ${row.cmPerUserDiff >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{fmtInrExact(row.cmPerUserDiff)}</td>
                    <td className="py-2 px-3 text-right">{fmtPValue(row.opuPValue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Randomisation Balance Checks */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Randomisation Balance Checks</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Check</th>
                <th className="py-2.5 px-4 font-semibold">Treatment</th>
                <th className="py-2.5 px-4 font-semibold">Control</th>
                <th className="py-2.5 px-4 font-semibold text-right">p-value</th>
                <th className="py-2.5 px-4 font-semibold">Status</th>
                <th className="py-2.5 px-4 font-semibold">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {r.randomizationChecks.map((rc) => (
                <tr key={rc.check}>
                  <td className="py-2.5 px-4 font-medium text-slate-900">{rc.check}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">{rc.treatmentValue}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">{rc.controlValue}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-right">{fmtPValue(rc.pValue)}</td>
                  <td className="py-2.5 px-4"><StatusText status={rc.status === 'balanced' ? 'passed' : rc.status === 'warning' ? 'warning' : 'unresolved'} label={rc.status} /></td>
                  <td className="py-2.5 px-4 text-slate-500">{rc.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Data Validation Status & Unresolved Assumptions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Experiment Validation Audit</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3 font-semibold">ID</th>
                  <th className="py-2 px-3 font-semibold">Check</th>
                  <th className="py-2 px-3 font-semibold">Actual</th>
                  <th className="py-2 px-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {r.validationChecks.map((vc) => (
                  <tr key={vc.id}>
                    <td className="py-2 px-3 font-mono font-semibold text-slate-600">{vc.id}</td>
                    <td className="py-2 px-3 font-medium text-slate-900">{vc.check}</td>
                    <td className="py-2 px-3 text-slate-600 font-mono text-[11px]">{vc.appValue}</td>
                    <td className="py-2 px-3"><StatusText status={vc.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Unresolved Issues &amp; Assumptions</h3>
          </div>
          <div className="divide-y divide-slate-100">
            {r.unresolvedIssues.map((ui) => (
              <div key={ui.area} className="px-4 py-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{ui.area}</span>
                  <StatusText
                    status={ui.severity === 'high' ? 'warning' : ui.severity === 'medium' ? 'warning' : 'passed'}
                    label={ui.severity.toUpperCase()}
                  />
                </div>
                <p className="mt-1 text-slate-700">{ui.issue}</p>
                <p className="mt-0.5 text-slate-500">{ui.impact}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Business Recommendations */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Data-Backed Action Plan</h3>
        </div>
        <div className="divide-y divide-slate-100">
          {r.recommendations.actions.map((a) => (
            <div key={a.title} className="p-4 text-xs grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="font-semibold text-slate-900">{a.title}</div>
              <div className="text-slate-600"><span className="font-semibold text-slate-700">Evidence:</span> {a.evidence}</div>
              <div className="text-slate-800"><span className="font-semibold text-slate-900">Action:</span> {a.recommendation}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
