import { Download, FileCode, FileSpreadsheet, FileText } from 'lucide-react';
import { AnalyticsSnapshotResponse } from '../../../shared/types';
import { fmtInrExact, fmtNumber, fmtPct } from '../../utils/format';
import { downloadDataQualityPdfReport } from '../../utils/pdfReport';
import { EmptyDatasetCallout, KpiCard, SectionTitle, StatusText } from '../UiPrimitives';

interface Props {
  snapshot: AnalyticsSnapshotResponse;
  onUploadClick: () => void;
}

export function CleaningQualityView({ snapshot, onUploadClick }: Props) {
  const cr = snapshot.cleaningReport;
  if (snapshot.status !== 'ready' || !cr) {
    return (
      <div className="space-y-6">
        <SectionTitle
          title="Data Cleaning & Data Quality"
          subtitle="Automated audit of duplicates, city spellings, UTC-to-IST conversions, test orders, refund linkage, missing values, and data types."
        />
        <EmptyDatasetCallout onUploadClick={onUploadClick} />
      </div>
    );
  }

  const cityRowsToShow = cr.cityCorrectionsRaw?.length ? cr.cityCorrectionsRaw : cr.cityCorrections;

  return (
    <div className="space-y-6">
      <SectionTitle
        title="Data Cleaning & Data Quality Audit"
        subtitle={`Night = 00:00–04:00 IST · Launch = 28 Sep 2026 00:00 IST · Range: ${cr.minDateIst ?? 'N/A'} to ${cr.maxDateIst ?? 'N/A'} (${cr.totalWeeksCovered} weeks).`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void downloadDataQualityPdfReport(snapshot)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              PDF Report
            </button>
            <a
              href="/api/export/data-quality-md"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition"
            >
              <FileText className="w-3.5 h-3.5" />
              Methodology (.md)
            </a>
            <a
              href="/api/export/data-quality-json"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition"
            >
              <FileCode className="w-3.5 h-3.5" />
              Audit JSON (.json)
            </a>
            <a
              href="/api/export/refunds-csv"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Refunds CSV
            </a>
            <a
              href="/api/export/cleaned-csv"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Cleaned CSV
            </a>
          </div>
        }
      />

      {/* Exact Reconciliation Strip */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Exact Row Reconciliation (Zero Silent Drops)
          </div>
          <div className="font-mono tabular-nums text-xs md:text-sm text-slate-900 mt-1">
            <span className="font-semibold">{fmtNumber(cr.originalOrderRows)}</span> raw ={' '}
            <span className="font-semibold text-emerald-700">{fmtNumber(cr.finalCleanedDeliveredAll16Weeks)}</span> delivered +{' '}
            <span className="font-semibold text-blue-700">{fmtNumber(cr.uniqueRefundRows)}</span> unique refunds +{' '}
            <span className="font-semibold text-slate-700">{fmtNumber(cr.nonDeliveredRowsExcluded)}</span> cancelled +{' '}
            <span className="font-semibold text-slate-700">{fmtNumber(cr.testOrdersRemoved)}</span> test +{' '}
            <span className="font-semibold text-amber-700">{fmtNumber(cr.duplicateRowsRemoved)}</span> duplicates
          </div>
        </div>
        <StatusText
          status={cr.reconciliationDiff === 0 ? 'passed' : 'warning'}
          label={cr.reconciliationDiff === 0 ? 'Reconciled (diff = 0)' : `Variance: ${cr.reconciliationDiff}`}
        />
      </div>

      {/* Core Cleaning Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <KpiCard
          label="Original Raw Order Rows"
          value={fmtNumber(cr.originalOrderRows)}
          subtext={`${fmtNumber(cr.rawDeliveredRows)} deliv · ${fmtNumber(cr.rawRefundRows)} ref · ${fmtNumber(cr.rawCancelledRows)} canc`}
        />
        <KpiCard
          label="Duplicates Removed"
          value={fmtNumber(cr.duplicateRowsRemoved)}
          subtext={`${fmtNumber(cr.duplicateBreakdown.substantiveConflicts)} substantive conflicts`}
          tone={cr.duplicateRowsRemoved > 0 ? 'accent' : 'neutral'}
        />
        <KpiCard
          label="Unique Test Orders Removed"
          value={fmtNumber(cr.testOrdersRemoved)}
          subtext={`${fmtNumber(cr.rawTestRows)} raw · ${fmtNumber(cr.testOrdersBreakdown.regexFalsePositives)} regex FP`}
        />
        <KpiCard
          label="UTC Rows Identified"
          value={fmtNumber(cr.utcTimestampsIdentified)}
          subtext={`${fmtNumber(cr.utcTimestampsConverted)} delivered shifted +05:30`}
          tone="accent"
        />
        <KpiCard
          label="City Variants Standardised"
          value={fmtNumber(cr.cityCorrectionsRawCount)}
          subtext={`${cr.cityRawDistinctCount} raw → ${cr.cityCanonicalDistinctCount} canonical cities`}
        />
        <KpiCard
          label="Unique Refunds Linked"
          value={fmtNumber(cr.refundRowsLinked)}
          subtext={`of ${fmtNumber(cr.uniqueRefundRows)} unique · ${fmtNumber(cr.refundRowsOrphaned)} orphaned`}
          tone={cr.refundRowsOrphaned === 0 && cr.uniqueRefundRows > 0 ? 'positive' : 'negative'}
        />
        <KpiCard
          label="Cleaned Delivered (All 16 Wks)"
          value={fmtNumber(cr.finalCleanedDeliveredAll16Weeks)}
          subtext="Unique non-test DELIVERED"
          tone="positive"
        />
        <KpiCard
          label="Cleaned Delivered (Since Launch)"
          value={fmtNumber(cr.finalCleanedDeliveredSinceLaunch)}
          subtext={`${cr.postLaunchWeeksCovered} post-launch weeks`}
          tone="positive"
        />
      </div>

      {/* Before / After Comparison */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Before vs After Cleaning Comparison</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Metric</th>
                <th className="py-2.5 px-4 font-semibold text-right">Before Cleaning</th>
                <th className="py-2.5 px-4 font-semibold text-right">After Cleaning</th>
                <th className="py-2.5 px-4 font-semibold text-right">Change / Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cr.beforeAfterComparison.map((row) => (
                <tr key={row.metric} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-medium text-slate-900">{row.metric}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-600">{row.before}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-right font-semibold text-slate-900">{row.after}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-right text-blue-700">{row.delta}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Duplicate & Test-Order Breakdowns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Duplicate Row Breakdown (All Statuses)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Deduplicated by <span className="font-mono">order_id</span> across all statuses before filtering so duplicate refunds and tests are never double-counted.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2 px-4 font-semibold">Category</th>
                  <th className="py-2 px-4 font-semibold text-right">Extra Rows</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2 px-4 text-slate-800">DELIVERED (non-test)</td>
                  <td className="py-2 px-4 font-mono tabular-nums text-right font-medium text-slate-900">{fmtNumber(cr.duplicateBreakdown.deliveredNonTest)}</td>
                </tr>
                <tr>
                  <td className="py-2 px-4 text-slate-800">REFUNDED (<span className="font-mono">-R</span> suffix rows)</td>
                  <td className="py-2 px-4 font-mono tabular-nums text-right font-medium text-slate-900">{fmtNumber(cr.duplicateBreakdown.refunds)}</td>
                </tr>
                <tr>
                  <td className="py-2 px-4 text-slate-800">CANCELLED (non-test)</td>
                  <td className="py-2 px-4 font-mono tabular-nums text-right font-medium text-slate-900">{fmtNumber(cr.duplicateBreakdown.cancelledNonTest)}</td>
                </tr>
                <tr>
                  <td className="py-2 px-4 text-slate-800">DELIVERED (<span className="font-mono">is_test=True</span>)</td>
                  <td className="py-2 px-4 font-mono tabular-nums text-right font-medium text-slate-900">{fmtNumber(cr.duplicateBreakdown.deliveredTest)}</td>
                </tr>
                <tr>
                  <td className="py-2 px-4 text-slate-800">CANCELLED (<span className="font-mono">is_test=True</span>)</td>
                  <td className="py-2 px-4 font-mono tabular-nums text-right font-medium text-slate-900">{fmtNumber(cr.duplicateBreakdown.cancelledTest)}</td>
                </tr>
                <tr className="bg-slate-50 font-semibold">
                  <td className="py-2 px-4 text-slate-900">Total Duplicate Rows Removed</td>
                  <td className="py-2 px-4 font-mono tabular-nums text-right text-slate-900">{fmtNumber(cr.duplicateRowsRemoved)}</td>
                </tr>
                <tr>
                  <td className="py-2 px-4 text-slate-600">Substantive field conflicts (customer, store, rider, status, GMV, discount, fee, UTC ts)</td>
                  <td className="py-2 px-4 font-mono tabular-nums text-right font-semibold text-emerald-700">{fmtNumber(cr.duplicateBreakdown.substantiveConflicts)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Test-Order &amp; Accidental Removal Verification</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Confirms removal relies strictly on the explicit <span className="font-mono">is_test</span> column and audits whether any real business rows were dropped.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2 px-4 font-semibold">Test-Order Category</th>
                  <th className="py-2 px-4 font-semibold text-right">Count</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2 px-4 text-slate-800">Raw rows flagged <span className="font-mono">is_test=True</span></td>
                  <td className="py-2 px-4 font-mono tabular-nums text-right text-slate-900">{fmtNumber(cr.testOrdersBreakdown.rawTotal)}</td>
                </tr>
                <tr>
                  <td className="py-2 px-4 text-slate-800">Duplicate <span className="font-mono">is_test=True</span> rows (counted above)</td>
                  <td className="py-2 px-4 font-mono tabular-nums text-right text-slate-600">
                    {fmtNumber(cr.duplicateBreakdown.deliveredTest + cr.duplicateBreakdown.cancelledTest)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 px-4 text-slate-800">Unique DELIVERED test orders removed</td>
                  <td className="py-2 px-4 font-mono tabular-nums text-right font-medium text-slate-900">{fmtNumber(cr.testOrdersBreakdown.uniqueDelivered)}</td>
                </tr>
                <tr>
                  <td className="py-2 px-4 text-slate-800">Unique CANCELLED test orders removed</td>
                  <td className="py-2 px-4 font-mono tabular-nums text-right font-medium text-slate-900">{fmtNumber(cr.testOrdersBreakdown.uniqueCancelled)}</td>
                </tr>
                <tr>
                  <td className="py-2 px-4 text-slate-800">Unique REFUNDED test orders removed</td>
                  <td className="py-2 px-4 font-mono tabular-nums text-right font-medium text-slate-900">{fmtNumber(cr.testOrdersBreakdown.uniqueRefunded)}</td>
                </tr>
                <tr className="bg-slate-50 font-semibold">
                  <td className="py-2 px-4 text-slate-900">Unique Test Orders Removed</td>
                  <td className="py-2 px-4 font-mono tabular-nums text-right text-slate-900">{fmtNumber(cr.testOrdersRemoved)}</td>
                </tr>
                <tr>
                  <td className="py-2 px-4 text-slate-600">Regex false positives on <span className="font-mono">is_test=False</span></td>
                  <td className="py-2 px-4 font-mono tabular-nums text-right font-semibold text-emerald-700">{fmtNumber(cr.testOrdersBreakdown.regexFalsePositives)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Accidental Removal Audit Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Accidental Removal Audit</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Verifies no valid delivered business records were dropped due to duplicates, test regex rules, city normalization, timezone shifts, or refund linking.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Audit Check</th>
                <th className="py-2.5 px-4 font-semibold">Result</th>
                <th className="py-2.5 px-4 font-semibold">Status</th>
                <th className="py-2.5 px-4 font-semibold">Evidence / Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cr.accidentalRemovalAudit.map((a) => (
                <tr key={a.check} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-medium text-slate-900">{a.check}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-800">{a.result}</td>
                  <td className="py-2.5 px-4">
                    <StatusText status={a.status} label={a.status === 'passed' ? 'Passed' : a.status === 'warning' ? 'Review' : 'Unresolved'} />
                  </td>
                  <td className="py-2.5 px-4 text-slate-500">{a.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Refund Linkage Proof */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Refund Records &amp; Original Order Linkage</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Refund <span className="font-mono">order_id</span> values carry a <span className="font-mono">-R</span> suffix (e.g. <span className="font-mono">O0306630-R</span>). Stripping the suffix links every unique refund directly to its original <span className="font-mono">DELIVERED</span> non-test order.
            </p>
          </div>
          <div className="text-right font-mono tabular-nums text-xs text-slate-700 shrink-0">
            <div>
              <span className="font-semibold text-emerald-700">{fmtNumber(cr.refundRowsLinked)}</span> / {fmtNumber(cr.uniqueRefundRows)} linked ({fmtNumber(cr.refundRowsOrphaned)} orphaned)
            </div>
            <div className="text-slate-500">
              {fmtNumber(cr.refundRowsLinkedToPostLaunch)} post-launch · {fmtInrExact(cr.refundTotalGmvAll16Weeks)} total (16 wks)
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2 px-4 font-semibold">Refund Order ID</th>
                <th className="py-2 px-4 font-semibold">Original Order ID</th>
                <th className="py-2 px-4 font-semibold">City</th>
                <th className="py-2 px-4 font-semibold text-right">Refund Amount</th>
                <th className="py-2 px-4 font-semibold text-right">Original GMV</th>
                <th className="py-2 px-4 font-semibold">Segment</th>
                <th className="py-2 px-4 font-semibold">Linked</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cr.refundSampleLinks.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 px-4 text-center text-slate-500">
                    No refund rows detected in orders.csv.
                  </td>
                </tr>
              ) : (
                cr.refundSampleLinks.map((r) => (
                  <tr key={r.refundOrderId} className="hover:bg-slate-50/70">
                    <td className="py-2 px-4 font-mono text-rose-700">{r.refundOrderId}</td>
                    <td className="py-2 px-4 font-mono text-slate-900">{r.originalOrderId}</td>
                    <td className="py-2 px-4 text-slate-700">{r.city}</td>
                    <td className="py-2 px-4 font-mono tabular-nums text-right text-rose-700">{fmtInrExact(r.refundAmount)}</td>
                    <td className="py-2 px-4 font-mono tabular-nums text-right text-slate-700">
                      {r.originalGmv !== null ? fmtInrExact(r.originalGmv) : '—'}
                    </td>
                    <td className="py-2 px-4 text-slate-700">{r.orderType}</td>
                    <td className="py-2 px-4">
                      <StatusText status={r.linked ? 'passed' : 'warning'} label={r.linked ? 'Linked' : 'Orphaned'} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Timezone Audit per source_system */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">UTC vs IST Timezone Inference by Source System</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Explicit timezone suffixes and empirical hourly peak distributions establish the convention per <span className="font-mono">source_system</span> before converting timestamps to IST (+05:30).
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 font-semibold">source_system</th>
                <th className="py-2.5 px-4 font-semibold text-right">Total Rows</th>
                <th className="py-2.5 px-4 font-semibold text-right">Explicit UTC</th>
                <th className="py-2.5 px-4 font-semibold text-right">Explicit IST</th>
                <th className="py-2.5 px-4 font-semibold text-right">Naive</th>
                <th className="py-2.5 px-4 font-semibold">Decision</th>
                <th className="py-2.5 px-4 font-semibold text-right">Peak Hr (Before→After)</th>
                <th className="py-2.5 px-4 font-semibold">Rationale</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cr.timezoneBySystem.map((s) => (
                <tr key={s.sourceSystem} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-mono font-medium text-slate-900">{s.sourceSystem}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-700">{fmtNumber(s.totalRows)}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-600">{fmtNumber(s.explicitUtcCount)}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-600">{fmtNumber(s.explicitIstCount)}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-600">{fmtNumber(s.naiveTimestampCount)}</td>
                  <td className="py-2.5 px-4">
                    <StatusText
                      status={s.inferredTimezone === 'UTC' ? 'warning' : 'passed'}
                      label={s.inferredTimezone === 'UTC' ? 'UTC → +05:30 IST' : s.inferredTimezone}
                    />
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-700">
                    {s.peakHourBeforeConversion !== null ? `${s.peakHourBeforeConversion}:00 → ${s.peakHourAfterConversion}:00` : '—'}
                  </td>
                  <td className="py-2.5 px-4 text-slate-500 max-w-xs">{s.decisionRationale}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Raw Untrimmed City Spellings + Missing Values Explained */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">City Standardisation (Raw Untrimmed Spellings)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {cr.cityRawDistinctCount} distinct raw values mapped to {cr.cityCanonicalDistinctCount} canonical cities (whitespace preserved with quotes).
            </p>
          </div>
          <div className="overflow-x-auto max-h-[340px]">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 sticky top-0">
                <tr>
                  <th className="py-2 px-4 font-semibold">Raw Spelling</th>
                  <th className="py-2 px-4 font-semibold">Canonical City</th>
                  <th className="py-2 px-4 font-semibold text-right">Raw Rows</th>
                  <th className="py-2 px-4 font-semibold">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cityRowsToShow.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 px-4 text-center text-slate-500">
                      No inconsistent city spellings detected.
                    </td>
                  </tr>
                ) : (
                  cityRowsToShow.map((c) => (
                    <tr key={`${JSON.stringify(c.rawValue)}-${c.normalizedCity}`} className="hover:bg-slate-50/70">
                      <td className="py-2 px-4 font-mono whitespace-pre text-rose-700">{JSON.stringify(c.rawValue)}</td>
                      <td className="py-2 px-4 font-medium text-emerald-700">{c.normalizedCity}</td>
                      <td className="py-2 px-4 font-mono tabular-nums text-right text-slate-700">{fmtNumber(c.rowCount)}</td>
                      <td className="py-2 px-4 text-slate-500">{c.reason}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Missing Values Audit &amp; Explanation</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Compares missing counts across all raw rows vs <span className="font-mono">DELIVERED</span> rows to distinguish expected nulls from true data gaps.
            </p>
          </div>
          <div className="overflow-x-auto max-h-[340px]">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 sticky top-0">
                <tr>
                  <th className="py-2 px-4 font-semibold">Column</th>
                  <th className="py-2 px-4 font-semibold text-right">All Raw</th>
                  <th className="py-2 px-4 font-semibold text-right">DELIVERED</th>
                  <th className="py-2 px-4 font-semibold">Explanation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cr.missingValuesExplained.length === 0 ? (
                  cr.missingValues.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 px-4 text-center text-slate-500">
                        No missing values detected in orders.csv.
                      </td>
                    </tr>
                  ) : (
                    cr.missingValues.map((m) => (
                      <tr key={m.column} className="hover:bg-slate-50/70">
                        <td className="py-2 px-4 font-mono text-slate-900">{m.column}</td>
                        <td className="py-2 px-4 font-mono tabular-nums text-right text-slate-700">{fmtNumber(m.missingCount)}</td>
                        <td className="py-2 px-4 font-mono tabular-nums text-right text-slate-500">{fmtPct(m.missingPct)}</td>
                        <td className="py-2 px-4 text-slate-500">{m.handling}</td>
                      </tr>
                    ))
                  )
                ) : (
                  cr.missingValuesExplained.map((m) => (
                    <tr key={m.column} className="hover:bg-slate-50/70">
                      <td className="py-2 px-4 font-mono text-slate-900">{m.column}</td>
                      <td className="py-2 px-4 font-mono tabular-nums text-right text-slate-700">{fmtNumber(m.missingCount)}</td>
                      <td
                        className={`py-2 px-4 font-mono tabular-nums text-right font-semibold ${
                          m.missingOnDelivered === 0 ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {fmtNumber(m.missingOnDelivered)}
                      </td>
                      <td className="py-2 px-4 text-slate-500">{m.explanation}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Documented Cleaning Decisions */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Documented Cleaning Decisions Log</h3>
        </div>
        <div className="divide-y divide-slate-100">
          {cr.decisions.map((d) => (
            <div key={d.id} className="p-4 flex flex-col md:flex-row md:items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-blue-700">
                  {d.id} · {d.category}
                </div>
                <div className="text-sm font-semibold text-slate-900 mt-0.5">{d.issue}</div>
                <p className="text-xs text-slate-600 mt-1">{d.action}</p>
                <p className="text-xs text-slate-500 mt-0.5">Rationale: {d.rationale}</p>
              </div>
              <div className="font-mono tabular-nums text-sm font-semibold text-slate-800 shrink-0">
                {fmtNumber(d.rowsAffected)} rows
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Data Type Issues */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Data Type Parsing Issues</h3>
        </div>
        {cr.dataTypeIssues.length === 0 ? (
          <div className="px-5 py-4 text-xs text-emerald-700">
            Zero invalid numeric or timestamp parsing failures detected across all {fmtNumber(cr.originalOrderRows)} raw rows in orders.csv.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2 px-4 font-semibold">Column</th>
                  <th className="py-2 px-4 font-semibold text-right">Invalid Rows</th>
                  <th className="py-2 px-4 font-semibold">Sample Bad Values</th>
                  <th className="py-2 px-4 font-semibold">Handling</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cr.dataTypeIssues.map((dt) => (
                  <tr key={dt.column}>
                    <td className="py-2 px-4 font-mono text-slate-900">{dt.column}</td>
                    <td className="py-2 px-4 font-mono tabular-nums text-right">{fmtNumber(dt.invalidCount)}</td>
                    <td className="py-2 px-4 font-mono text-rose-700">{dt.sampleBadValues.join(', ')}</td>
                    <td className="py-2 px-4 text-slate-600">{dt.handling}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
