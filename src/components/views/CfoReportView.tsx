import { Download, Printer } from 'lucide-react';
import { AnalyticsSnapshotResponse } from '../../../shared/types';
import { fmtInr, fmtInrExact, fmtNumber, fmtPct, fmtPValue } from '../../utils/format';
import { downloadCfoPdfReport } from '../../utils/pdfReport';
import { EmptyDatasetCallout, SectionTitle } from '../UiPrimitives';

interface Props {
  snapshot: AnalyticsSnapshotResponse;
  onUploadClick: () => void;
}

export function CfoReportView({ snapshot, onUploadClick }: Props) {
  const rep = snapshot.cfoReport;
  const k = snapshot.kpis;

  if (snapshot.status !== 'ready' || !rep || !rep.available || !k) {
    return (
      <div className="space-y-6">
        <SectionTitle
          title="One-Page CFO Business Report"
          subtitle="Executive recommendation answering whether Ziptto should continue, modify, or stop midnight-to-4 AM delivery."
        />
        <EmptyDatasetCallout onUploadClick={onUploadClick} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <SectionTitle
        title="One-Page CFO Business Report"
        subtitle="Evidence-based decision memo generated directly from cleaned post-launch financials."
        action={
          <div className="flex items-center gap-2 no-print">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            <button
              onClick={() => downloadCfoPdfReport(snapshot)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download PDF
            </button>
          </div>
        }
      />

      {/* Executive One-Page Sheet */}
      <article className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="bg-navy-900 text-white px-8 py-6">
          <div className="text-xs text-indigo-300 font-medium">
            Confidential Board Memo · Ziptto Night Owl Analytics · {new Date().toISOString().slice(0, 10)}
          </div>
          <h3 className="mt-1.5 text-2xl font-bold">Are Late-Night Orders Making or Losing Money?</h3>
          <p className="mt-1 text-sm text-slate-300">
            Recommendation: <span className="font-semibold text-white">{rep.decision} — {rep.decisionTitle}</span>
          </p>
        </div>

        <div className="p-8 space-y-7">
          {/* 1. Executive Summary */}
          <section>
            <h4 className="text-sm font-bold text-slate-900 mb-2">1. Executive Summary</h4>
            <p className="text-sm text-slate-700 leading-relaxed">{rep.executiveSummary}</p>
          </section>

          {/* 2. Financial Performance & 3. Night vs Day */}
          <section>
            <h4 className="text-sm font-bold text-slate-900 mb-2.5">2. Financial Performance &amp; Night vs Day Comparison</h4>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3 font-semibold">Segment</th>
                    <th className="py-2 px-3 font-semibold text-right">Orders</th>
                    <th className="py-2 px-3 font-semibold text-right">Net GMV</th>
                    <th className="py-2 px-3 font-semibold text-right">Net Revenue</th>
                    <th className="py-2 px-3 font-semibold text-right">Rider Cost</th>
                    <th className="py-2 px-3 font-semibold text-right">Packaging</th>
                    <th className="py-2 px-3 font-semibold text-right">Store Ovh</th>
                    <th className="py-2 px-3 font-semibold text-right">Contribution Margin</th>
                    <th className="py-2 px-3 font-semibold text-right">CM / Ord</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {snapshot.segmentComparison.map((s) => (
                    <tr key={s.segment}>
                      <td className="py-2 px-3 font-sans font-semibold text-slate-900">{s.segment}</td>
                      <td className="py-2 px-3 text-right">{fmtNumber(s.orders)}</td>
                      <td className="py-2 px-3 text-right">{fmtInr(s.netGmv)}</td>
                      <td className="py-2 px-3 text-right">{fmtInr(s.netRevenue)}</td>
                      <td className="py-2 px-3 text-right">{fmtInr(s.riderCost)}</td>
                      <td className="py-2 px-3 text-right">{fmtInr(s.packagingCost)}</td>
                      <td className="py-2 px-3 text-right">{fmtInr(s.nightStoreCost)}</td>
                      <td className={`py-2 px-3 text-right font-bold ${s.contributionMargin >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {fmtInr(s.contributionMargin)}
                      </td>
                      <td className={`py-2 px-3 text-right font-bold ${s.cmPerOrder >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {fmtInrExact(s.cmPerOrder)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 4. City-Wise Profitability */}
          <section>
            <h4 className="text-sm font-bold text-slate-900 mb-2.5">3. City-Wise Profitability</h4>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3 font-semibold">City</th>
                    <th className="py-2 px-3 font-semibold text-right">Net GMV</th>
                    <th className="py-2 px-3 font-semibold text-right">Night Orders</th>
                    <th className="py-2 px-3 font-semibold text-right">Store-Nights</th>
                    <th className="py-2 px-3 font-semibold text-right">Zero-Ord Nights</th>
                    <th className="py-2 px-3 font-semibold text-right">Night CM</th>
                    <th className="py-2 px-3 font-semibold text-right">Night CM / Ord</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {snapshot.cityMetrics.map((c) => (
                    <tr key={c.city}>
                      <td className="py-2 px-3 font-sans font-semibold text-slate-900">{c.city}</td>
                      <td className="py-2 px-3 text-right">{fmtInr(c.netGmv)}</td>
                      <td className="py-2 px-3 text-right">{fmtNumber(c.nightOrders)}</td>
                      <td className="py-2 px-3 text-right">{fmtNumber(c.storeNights)}</td>
                      <td className="py-2 px-3 text-right">{fmtNumber(c.zeroOrderStoreNights)}</td>
                      <td className={`py-2 px-3 text-right font-semibold ${c.nightContributionMargin >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {fmtInr(c.nightContributionMargin)}
                      </td>
                      <td className={`py-2 px-3 text-right font-semibold ${c.nightCmPerOrder >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {fmtInrExact(c.nightCmPerOrder)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 5. Experiment Findings */}
          {snapshot.experiment?.available && snapshot.experiment.treatment && snapshot.experiment.control && (
            <section>
              <h4 className="text-sm font-bold text-slate-900 mb-2">4. Free-Delivery Experiment Findings</h4>
              <p className="text-sm text-slate-700 leading-relaxed">
                Free Delivery generated{' '}
                <span className="font-mono font-semibold">{snapshot.experiment.treatment.nightOrdersPerUser.toFixed(4)}</span>{' '}
                night orders/assigned user vs{' '}
                <span className="font-mono font-semibold">{snapshot.experiment.control.nightOrdersPerUser.toFixed(4)}</span>{' '}
                in Control (lift:{' '}
                <span className="font-mono font-semibold">
                  {snapshot.experiment.relativeLiftPct !== null ? `${snapshot.experiment.relativeLiftPct.toFixed(2)}%` : 'N/A'}
                </span>
                , p = {fmtPValue(snapshot.experiment.ordersPerUserTest?.pValue)}). Conversion moved from{' '}
                {fmtPct(snapshot.experiment.control.conversionRatePct)} to{' '}
                {fmtPct(snapshot.experiment.treatment.conversionRatePct)}.{' '}
                {snapshot.experiment.profitabilityVerdict}
              </p>
            </section>
          )}

          {/* 6. Three Important Insights */}
          <section>
            <h4 className="text-sm font-bold text-slate-900 mb-2.5">5. Three Important Business Insights</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {rep.keyInsights.map((ins, i) => (
                <div key={i} className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                  <div className="text-xs font-mono text-blue-700 font-semibold">Insight {i + 1}</div>
                  <div className="text-sm font-semibold text-slate-900 mt-1">{ins.title}</div>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{ins.evidence}</p>
                  <p className="text-xs text-slate-800 font-medium mt-2 leading-relaxed">{ins.implication}</p>
                </div>
              ))}
            </div>
          </section>

          {/* 7. Business Risks & 8. Final Recommendation */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <section>
              <h4 className="text-sm font-bold text-slate-900 mb-2.5">6. Business Risks</h4>
              <div className="space-y-2.5">
                {rep.risks.map((r, i) => (
                  <div key={i} className="border border-slate-200 rounded-lg p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">{r.risk}</span>
                      <span
                        className={`text-[11px] font-semibold ${
                          r.severity === 'High'
                            ? 'text-rose-700'
                            : r.severity === 'Medium'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {r.severity}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{r.mitigation}</p>
                  </div>
                ))}
              </div>
            </section>

            <section>
              <h4 className="text-sm font-bold text-slate-900 mb-2.5">7. Final Recommendation &amp; 90-Day Plan</h4>
              <div className="space-y-2.5">
                {rep.actionPlan.map((a, i) => (
                  <div key={i} className="border border-slate-200 rounded-lg p-3">
                    <div className="text-xs font-mono font-semibold text-blue-700">{a.phase}</div>
                    <p className="text-xs text-slate-800 mt-1">{a.action}</p>
                    <div className="text-[11px] text-slate-500 mt-1">Target: {a.targetMetric}</div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      </article>
    </div>
  );
}
