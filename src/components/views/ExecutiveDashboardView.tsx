import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
  Legend,
  Cell,
  ReferenceLine,
} from 'recharts';
import { AnalyticsSnapshotResponse } from '../../../shared/types';
import { fmtInr, fmtNumber, fmtPct } from '../../utils/format';
import { EmptyDatasetCallout, KpiCard, SectionTitle } from '../UiPrimitives';

interface Props {
  snapshot: AnalyticsSnapshotResponse;
  onUploadClick: () => void;
}

export function ExecutiveDashboardView({ snapshot, onUploadClick }: Props) {
  const k = snapshot.kpis;
  if (snapshot.status !== 'ready' || !k) {
    return (
      <div className="space-y-6">
        <SectionTitle
          title="Executive Dashboard"
          subtitle="Post-launch delivered performance, unit economics, and customer repeat behavior across active filters."
        />
        <EmptyDatasetCallout onUploadClick={onUploadClick} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <SectionTitle
        title="Executive Dashboard"
        subtitle={`Since launch (28 Sep 2026 00:00 IST) · ${fmtNumber(k.totalStoreNights)} night store-nights evaluated (${fmtNumber(k.zeroOrderStoreNights)} zero-order nights included).`}
      />

      {/* All 10 Required Executive KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <KpiCard
          label="1. Total Delivered Orders"
          value={fmtNumber(k.totalDeliveredOrders)}
          subtext={`Night: ${fmtNumber(k.nightOrders)} · Day: ${fmtNumber(k.dayOrders)}`}
        />
        <KpiCard
          label="2. Total GMV"
          value={fmtInr(k.totalGmv)}
          subtext={`Refunds: ${fmtInr(k.totalRefunds)}`}
        />
        <KpiCard
          label="3. Net GMV"
          value={fmtInr(k.netGmv)}
          subtext="Gross GMV minus linked refunds"
          tone="accent"
        />
        <KpiCard
          label="4. Night Orders"
          value={fmtNumber(k.nightOrders)}
          subtext="00:00–03:59 IST"
        />
        <KpiCard
          label="5. Night Order %"
          value={fmtPct(k.nightOrderPct)}
          subtext="Share of delivered orders"
        />
        <KpiCard
          label="6. Day Order %"
          value={fmtPct(k.dayOrderPct)}
          subtext="04:00–23:59 IST"
        />
        <KpiCard
          label="7. Night Contribution Margin"
          value={fmtInr(k.nightContributionMargin)}
          subtext={`${fmtInr(k.nightCmPerOrder, false)} / night order`}
          tone={k.nightContributionMargin >= 0 ? 'positive' : 'negative'}
        />
        <KpiCard
          label="8. Day Contribution Margin"
          value={fmtInr(k.dayContributionMargin)}
          subtext={`${fmtInr(k.dayCmPerOrder, false)} / day order`}
          tone={k.dayContributionMargin >= 0 ? 'positive' : 'negative'}
        />
        <KpiCard
          label="9. Night Repeat Rate"
          value={fmtPct(k.nightRepeatRate)}
          subtext="Customers with 2+ night orders"
          tone="accent"
        />
        <KpiCard
          label="10. Average Order Value"
          value={fmtInr(k.averageOrderValue, false)}
          subtext={`Night ${fmtInr(k.nightAov, false)} · Day ${fmtInr(k.dayAov, false)}`}
        />
      </div>

      {/* Row 1: Night vs Day Order Comparison + Hourly Order Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">Night vs Day Order &amp; GMV Comparison</h3>
          <p className="text-xs text-slate-500 mb-4">Volume and Net Revenue across the two operating windows.</p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={snapshot.segmentComparison} barGap={10}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="segment" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => fmtNumber(v)} />
                <Tooltip
                  formatter={(value, name) =>
                    name === 'Orders' ? fmtNumber(Number(value ?? 0)) : fmtInr(Number(value ?? 0), false)
                  }
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="orders" name="Orders" fill="#2563eb" radius={[4, 4, 0, 0]} />
                <Bar dataKey="netRevenue" name="Net Revenue (₹)" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">Hourly Order Distribution (IST)</h3>
          <p className="text-xs text-slate-500 mb-4">Night window (00:00–03:59 IST) highlighted in indigo.</p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={snapshot.hourlyMetrics}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="hourLabel" tick={{ fontSize: 10, fill: '#64748b' }} interval={2} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip formatter={(v) => fmtNumber(Number(v ?? 0))} />
                <Area
                  type="monotone"
                  dataKey="orders"
                  name="Delivered Orders"
                  stroke="#4f46e5"
                  fill="#6366f1"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2: City-wise GMV + City-wise Contribution Margin */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">City-Wise Gross &amp; Net GMV</h3>
          <p className="text-xs text-slate-500 mb-4">Ranked by Net GMV after deducting linked refund amounts.</p>
          <div className="h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={snapshot.cityMetrics}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="city" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => fmtInr(v)} />
                <Tooltip formatter={(v) => fmtInr(Number(v ?? 0), false)} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="gmv" name="Gross GMV" fill="#0c162b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="netGmv" name="Net GMV" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">City-Wise Contribution Margin (Night vs Day)</h3>
          <p className="text-xs text-slate-500 mb-4">Night CM includes full city-attributed store-night fixed overhead.</p>
          <div className="h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={snapshot.cityMetrics}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="city" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => fmtInr(v)} />
                <ReferenceLine y={0} stroke="#64748b" />
                <Tooltip formatter={(v) => fmtInr(Number(v ?? 0), false)} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="nightContributionMargin" name="Night CM" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                <Bar dataKey="dayContributionMargin" name="Day CM" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 3: Revenue Comparison + Night vs Day Profitability */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">Revenue vs Operating Costs (Night vs Day)</h3>
          <p className="text-xs text-slate-500 mb-4">Decomposes Net Revenue against Rider, Packaging, and Night Store Overhead.</p>
          <div className="h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={snapshot.segmentComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="segment" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => fmtInr(v)} />
                <Tooltip formatter={(v) => fmtInr(Number(v ?? 0), false)} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="netRevenue" name="Net Revenue" fill="#2563eb" radius={[4, 4, 0, 0]} />
                <Bar dataKey="riderCost" name="Rider Cost" fill="#0f172a" radius={[4, 4, 0, 0]} />
                <Bar dataKey="packagingCost" name="Packaging" fill="#64748b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="nightStoreCost" name="Night Store Ovh" fill="#dc2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">Night vs Day Profitability (CM per Order)</h3>
          <p className="text-xs text-slate-500 mb-4">Per-order unit contribution margin after allocating all applicable costs.</p>
          <div className="h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={snapshot.segmentComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="segment" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `₹${v}`} />
                <ReferenceLine y={0} stroke="#475569" />
                <Tooltip formatter={(v) => fmtInr(Number(v ?? 0), false)} />
                <Bar dataKey="cmPerOrder" name="CM per Order (₹)" radius={[6, 6, 0, 0]}>
                  {snapshot.segmentComparison.map((s) => (
                    <Cell key={s.segment} fill={s.cmPerOrder >= 0 ? '#16a34a' : '#dc2626'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
