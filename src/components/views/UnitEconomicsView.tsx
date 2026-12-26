import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ComposedChart,
  Line,
  AreaChart,
  Area,
  Cell,
} from 'recharts';
import { Download, FileSpreadsheet, FileText, FileCode2, FileJson, Search } from 'lucide-react';
import { AnalyticsSnapshotResponse } from '../../../shared/types';
import { fmtInr, fmtInrExact, fmtNumber, fmtPct } from '../../utils/format';
import { downloadUnitEconomicsPdfReport } from '../../utils/pdfReport';
import { EmptyDatasetCallout, KpiCard, SectionTitle, StatusText } from '../UiPrimitives';

interface Props {
  snapshot: AnalyticsSnapshotResponse;
  onUploadClick: () => void;
}

type BasisMode = 'refund_adj' | 'literal';

function buildQueryFromFilters(f: AnalyticsSnapshotResponse['filtersApplied']): string {
  const p = new URLSearchParams();
  if (f.city && f.city !== 'all') p.set('city', f.city);
  if (f.week && f.week !== 'all') p.set('week', f.week);
  if (f.dateFrom) p.set('dateFrom', f.dateFrom);
  if (f.dateTo) p.set('dateTo', f.dateTo);
  if (f.experimentGroup && f.experimentGroup !== 'all') p.set('experimentGroup', f.experimentGroup);
  const s = p.toString();
  return s ? `?${s}` : '';
}

export function UnitEconomicsView({ snapshot, onUploadClick }: Props) {
  const [basis, setBasis] = useState<BasisMode>('refund_adj');
  const [storeSearch, setStoreSearch] = useState('');
  const [storeSort, setStoreSort] = useState<'worst' | 'best' | 'orders'>('worst');

  const ue = snapshot.unitEconomics;
  const qs = buildQueryFromFilters(snapshot.filtersApplied);

  const filteredStores = useMemo(() => {
    if (!ue) return [];
    const term = storeSearch.trim().toLowerCase();
    const list = ue.stores.filter(
      (s) => !term || s.storeId.toLowerCase().includes(term) || s.city.toLowerCase().includes(term)
    );
    if (storeSort === 'best') return [...list].sort((a, b) => b.nightCmAdj - a.nightCmAdj);
    if (storeSort === 'orders') return [...list].sort((a, b) => b.nightOrders - a.nightOrders);
    return [...list].sort((a, b) => a.nightCmAdj - b.nightCmAdj);
  }, [ue, storeSearch, storeSort]);

  if (snapshot.status !== 'ready' || !ue || !ue.available) {
    return (
      <div className="space-y-6">
        <SectionTitle
          title="Unit Economics & Profitability Analysis"
          subtitle="Full revenue, cost structure, city and store-night P&L, break-even thresholds, and cross-checked validation from the original dataset."
        />
        <EmptyDatasetCallout onUploadClick={onUploadClick} />
      </div>
    );
  }

  const isLit = basis === 'literal';
  const nightNetRev = isLit ? ue.night.netRevenueLiteral : ue.night.netRevenueAdj;
  const nightCm = isLit ? ue.night.contributionMarginLiteral : ue.night.contributionMarginAdj;
  const nightCmOrd = isLit ? ue.night.cmPerOrderLiteral : ue.night.cmPerOrderAdj;
  const dayCm = isLit ? ue.day.contributionMarginLiteral : ue.day.contributionMarginAdj;
  const dayCmOrd = isLit ? ue.day.cmPerOrderLiteral : ue.day.cmPerOrderAdj;
  const beOrders = isLit ? ue.breakEven.breakEvenOrdersPerSnLiteral : ue.breakEven.breakEvenOrdersPerSnAdj;
  const beAdd = isLit ? ue.breakEven.additionalOrdersNeededPerSnLiteral : ue.breakEven.additionalOrdersNeededPerSnAdj;

  // Chart datasets
  const revVsCostData = [
    {
      segment: 'Night (00–04 IST)',
      NetRevenue: nightNetRev,
      RiderCost: ue.night.riderCost,
      PackagingCost: ue.night.packagingCost,
      FixedOverhead: ue.night.totalFixedCost,
    },
    {
      segment: 'Day (04–24 IST)',
      NetRevenue: isLit ? ue.day.netRevenueLiteral : ue.day.netRevenueAdj,
      RiderCost: ue.day.riderCost,
      PackagingCost: ue.day.packagingCost,
      FixedOverhead: 0,
    },
  ];

  const cmCompareData = [
    { segment: 'Night (00–04 IST)', cmPerOrder: nightCmOrd, totalCm: nightCm },
    { segment: 'Day (04–24 IST)', cmPerOrder: dayCmOrd, totalCm: dayCm },
  ];

  const cityChartData = ue.cities.map((c) => ({
    city: c.city,
    NightCmPerOrd: isLit ? c.nightCmPerOrderLiteral : c.nightCmPerOrderAdj,
    DayCmPerOrd: isLit ? c.dayCmPerOrderLiteral : c.dayCmPerOrderAdj,
    NightCm: isLit ? c.nightCmLiteral : c.nightCmAdj,
    OrdersPerSN: c.ordersPerStoreNight,
    BreakEven: isLit ? c.breakEvenOrdersPerSnLiteral : c.breakEvenOrdersPerSnAdj,
  }));

  const storeChartData = ue.stores.map((s) => ({
    storeId: s.storeId,
    city: s.city,
    cm: isLit ? s.nightCmLiteral : s.nightCmAdj,
    cmPerOrder: isLit ? s.nightCmPerOrderLiteral : s.nightCmPerOrderAdj,
    ordersPerNight: s.ordersPerNight,
  }));

  const sensitivityChartData = ue.breakEven.sensitivity.map((s) => ({
    x: s.ordersPerStoreNight,
    label: s.label,
    totalCm: isLit ? s.totalNightCmLiteral : s.totalNightCmAdj,
    cmPerOrder: isLit ? s.cmPerOrderLiteral : s.cmPerOrderAdj,
  }));

  const weeklyChartData = ue.weekly.map((w) => ({
    week: `${w.week} (${w.weekStart.slice(5)})`,
    NightCm: isLit ? w.nightCmLiteral : w.nightCmAdj,
    NightCmPerOrd: isLit ? w.nightCmPerOrderLiteral : w.nightCmPerOrderAdj,
    DayCm: w.dayCmAdj,
    OrdersPerSN: w.ordersPerStoreNight,
  }));

  return (
    <div className="space-y-6">
      {/* Header + Export Toolbar */}
      <SectionTitle
        title="Unit Economics & Profitability Analysis"
        subtitle={`${ue.dateFrom} to ${ue.dateTo} (${ue.operatingDays} nights) · ${ue.nightEnabledStoresCount} night-enabled stores (${fmtNumber(ue.totalStoreNights)} store-nights) · ${ue.dayOnlyStoresCount} day-only stores (₹0 night overhead).`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => downloadUnitEconomicsPdfReport(snapshot)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-navy-900 hover:bg-navy-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              PDF Report
            </button>
            <a
              href={`/api/export/unit-economics-xlsx${qs}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel (.xlsx)
            </a>
            <a
              href={`/api/export/unit-economics-csv${qs}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </a>
            <a
              href={`/api/export/unit-economics-json${qs}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <FileJson className="w-3.5 h-3.5" />
              JSON
            </a>
            <a
              href={`/api/export/unit-economics-sql${qs}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              SQL
            </a>
            <a
              href={`/api/export/unit-economics-md${qs}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="w-3.5 h-3.5" />
              Methodology (.md)
            </a>
          </div>
        }
      />

      {/* Formula Basis Toggle + Verdict Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="max-w-3xl">
          <div className="text-xs font-semibold text-slate-500">
            {nightCm >= 0 ? 'Profitability Verdict: Positive' : 'Profitability Verdict: Loss-Making at Night'}
            <span aria-hidden="true"> · </span>
            <span className="font-normal">
              {isLit ? 'Literal cost_sheet.json basis' : 'Refund-Adjusted standard basis'}
            </span>
          </div>
          <p className="mt-1 text-base font-bold text-slate-900">
            {nightCm >= 0
              ? `Night delivery generates ${fmtInrExact(nightCm)} (${fmtInrExact(nightCmOrd)}/order) after ${fmtInr(ue.night.totalFixedCost)} store-night overhead.`
              : `Night delivery loses ${fmtInrExact(Math.abs(nightCm))} (${fmtInrExact(nightCmOrd)}/order) after ${fmtInr(ue.night.totalFixedCost)} store-night overhead.`}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Variable margin before store overhead is{' '}
            <span className="font-mono font-semibold text-emerald-700">
              {fmtInrExact(isLit ? ue.night.cmBeforeStorePerOrderLiteral : ue.night.cmBeforeStorePerOrderAdj)}/order
            </span>
            . At <span className="font-mono font-semibold">{ue.breakEven.currentOrdersPerStoreNight.toFixed(2)}</span> orders/store-night, the operation is{' '}
            <span className="font-mono font-semibold">
              {beAdd !== null && beAdd > 0 ? `${beAdd.toFixed(2)} below` : `${Math.abs(beAdd ?? 0).toFixed(2)} above`}
            </span>{' '}
            break-even ({beOrders?.toFixed(2) ?? 'N/A'} orders/store-night).
          </p>
        </div>

        {/* Segmented Control (Interactive Filter) */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 self-start lg:self-center">
          <button
            onClick={() => setBasis('refund_adj')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              basis === 'refund_adj' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Refund-Adjusted
          </button>
          <button
            onClick={() => setBasis('literal')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              basis === 'literal' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Literal cost_sheet.json
          </button>
        </div>
      </div>

      {/* 4 Headline KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard
          label="Night Net Revenue"
          value={fmtInr(nightNetRev)}
          subtext={`Exact: ${fmtInrExact(nightNetRev)} · Day: ${fmtInr(isLit ? ue.day.netRevenueLiteral : ue.day.netRevenueAdj)}`}
        />
        <KpiCard
          label="Night Operating Cost"
          value={fmtInr(ue.night.totalOperatingCost)}
          subtext={`Var ${fmtInr(ue.night.totalVariableCost)} + Fixed ${fmtInr(ue.night.totalFixedCost)}`}
          tone="neutral"
        />
        <KpiCard
          label="Night CM / Order"
          value={fmtInrExact(nightCmOrd)}
          subtext={`vs Day ${fmtInrExact(dayCmOrd)} · Total ${fmtInr(nightCm)}`}
          tone={nightCmOrd >= 0 ? 'positive' : 'negative'}
        />
        <KpiCard
          label="Break-Even Gap (Ord/SN)"
          value={beAdd !== null ? `${beAdd > 0 ? '+' : ''}${beAdd.toFixed(2)}` : 'N/A'}
          subtext={`Current ${ue.breakEven.currentOrdersPerStoreNight.toFixed(2)} vs BE ${beOrders?.toFixed(2) ?? '—'} ord/SN`}
          tone={beAdd !== null && beAdd <= 0 ? 'positive' : 'negative'}
        />
      </div>

      {/* Section 1 & 2: Full Revenue, Cost & Contribution Margin P&L Statement */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">1. Full Revenue, Cost &amp; Contribution Margin P&amp;L</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              GM {(ue.costInputs.grossMarginPct * 100).toFixed(0)}% · Packaging ₹{ue.costInputs.packagingCostPerOrder}/order · Store-night ₹{ue.costInputs.nightStoreCostPerStoreNight.toLocaleString('en-IN')}/night · Rider ₹{ue.costInputs.riderCostNight} night / ₹{ue.costInputs.riderCostShoulder} shoulder / ₹{ue.costInputs.riderCostDay} day.
            </p>
          </div>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            Zero-order store-nights: {fmtNumber(ue.zeroOrderStoreNights)} / {fmtNumber(ue.totalStoreNights)}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Line Item</th>
                <th className="py-2.5 px-4 font-semibold text-right">Night (00–04 IST)</th>
                <th className="py-2.5 px-4 font-semibold text-right">Day (04–24 IST)</th>
                <th className="py-2.5 px-4 font-semibold text-right">Combined Total</th>
                <th className="py-2.5 px-4 font-semibold text-right">Night / Order</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              <tr className="hover:bg-slate-50/60">
                <td className="py-2 px-4 font-sans font-medium text-slate-800">Delivered Orders</td>
                <td className="py-2 px-4 text-right">{fmtNumber(ue.night.orders)}</td>
                <td className="py-2 px-4 text-right">{fmtNumber(ue.day.orders)}</td>
                <td className="py-2 px-4 text-right font-semibold">{fmtNumber(ue.combined.orders)}</td>
                <td className="py-2 px-4 text-right text-slate-400">—</td>
              </tr>
              <tr className="hover:bg-slate-50/60">
                <td className="py-2 px-4 font-sans text-slate-700">Gross GMV</td>
                <td className="py-2 px-4 text-right">{fmtInrExact(ue.night.grossGmv)}</td>
                <td className="py-2 px-4 text-right">{fmtInrExact(ue.day.grossGmv)}</td>
                <td className="py-2 px-4 text-right">{fmtInrExact(ue.combined.grossGmv)}</td>
                <td className="py-2 px-4 text-right">{fmtInrExact(ue.night.aovGross)}</td>
              </tr>
              <tr className="hover:bg-slate-50/60">
                <td className="py-2 px-4 font-sans text-slate-700">Less: Discounts</td>
                <td className="py-2 px-4 text-right text-slate-600">-{fmtInrExact(ue.night.discounts)}</td>
                <td className="py-2 px-4 text-right text-slate-600">-{fmtInrExact(ue.day.discounts)}</td>
                <td className="py-2 px-4 text-right text-slate-600">-{fmtInrExact(ue.combined.discounts)}</td>
                <td className="py-2 px-4 text-right">-{fmtInrExact(ue.night.avgDiscountPerOrder)}</td>
              </tr>
              <tr className="hover:bg-slate-50/60">
                <td className="py-2 px-4 font-sans text-slate-700">Refunds GMV (Linked -R Ledger)</td>
                <td className="py-2 px-4 text-right text-rose-700">-{fmtInrExact(ue.night.refundsGmv)}</td>
                <td className="py-2 px-4 text-right text-rose-700">-{fmtInrExact(ue.day.refundsGmv)}</td>
                <td className="py-2 px-4 text-right text-rose-700">-{fmtInrExact(ue.combined.refundsGmv)}</td>
                <td className="py-2 px-4 text-right text-rose-700">{fmtPct(ue.night.refundRatePct, 2)}</td>
              </tr>
              <tr className="hover:bg-slate-50/60">
                <td className="py-2 px-4 font-sans text-slate-700">Goods Gross Margin ({(ue.costInputs.grossMarginPct * 100).toFixed(0)}%, Literal)</td>
                <td className="py-2 px-4 text-right">{fmtInrExact(ue.night.goodsGrossMarginLiteral)}</td>
                <td className="py-2 px-4 text-right">{fmtInrExact(ue.day.goodsGrossMarginLiteral)}</td>
                <td className="py-2 px-4 text-right">{fmtInrExact(ue.combined.goodsGrossMarginLiteral)}</td>
                <td className="py-2 px-4 text-right">{ue.night.orders ? fmtInrExact(ue.night.goodsGrossMarginLiteral / ue.night.orders) : '—'}</td>
              </tr>
              <tr className="hover:bg-slate-50/60">
                <td className="py-2 px-4 font-sans text-slate-700">Refund Impact on Goods Margin (22%)</td>
                <td className="py-2 px-4 text-right text-amber-700">-{fmtInrExact(ue.night.refundMarginImpact)}</td>
                <td className="py-2 px-4 text-right text-amber-700">-{fmtInrExact(ue.day.refundMarginImpact)}</td>
                <td className="py-2 px-4 text-right text-amber-700">-{fmtInrExact(ue.combined.refundMarginImpact)}</td>
                <td className="py-2 px-4 text-right text-amber-700">{ue.night.orders ? `-${fmtInrExact(ue.night.refundMarginImpact / ue.night.orders)}` : '—'}</td>
              </tr>
              <tr className="hover:bg-slate-50/60">
                <td className="py-2 px-4 font-sans text-slate-700">Plus: Delivery Fee Revenue</td>
                <td className="py-2 px-4 text-right text-emerald-700">+{fmtInrExact(ue.night.deliveryFees)}</td>
                <td className="py-2 px-4 text-right text-emerald-700">+{fmtInrExact(ue.day.deliveryFees)}</td>
                <td className="py-2 px-4 text-right text-emerald-700">+{fmtInrExact(ue.combined.deliveryFees)}</td>
                <td className="py-2 px-4 text-right text-emerald-700">+{fmtInrExact(ue.night.avgDeliveryFeePerOrder)}</td>
              </tr>
              <tr className="bg-slate-50/80 font-semibold">
                <td className="py-2.5 px-4 font-sans text-slate-900">
                  Net Revenue ({isLit ? 'Literal cost_sheet.json' : 'Refund-Adjusted'})
                </td>
                <td className="py-2.5 px-4 text-right text-slate-900">{fmtInrExact(nightNetRev)}</td>
                <td className="py-2.5 px-4 text-right text-slate-900">{fmtInrExact(isLit ? ue.day.netRevenueLiteral : ue.day.netRevenueAdj)}</td>
                <td className="py-2.5 px-4 text-right text-slate-900">{fmtInrExact(isLit ? ue.combined.netRevenueLiteral : ue.combined.netRevenueAdj)}</td>
                <td className="py-2.5 px-4 text-right text-slate-900">{ue.night.orders ? fmtInrExact(nightNetRev / ue.night.orders) : '—'}</td>
              </tr>
              <tr className="hover:bg-slate-50/60">
                <td className="py-2 px-4 font-sans text-slate-700">Less: Rider Cost (Variable, by IST Hour)</td>
                <td className="py-2 px-4 text-right">-{fmtInrExact(ue.night.riderCost)}</td>
                <td className="py-2 px-4 text-right">-{fmtInrExact(ue.day.riderCost)}</td>
                <td className="py-2 px-4 text-right">-{fmtInrExact(ue.combined.riderCost)}</td>
                <td className="py-2 px-4 text-right">-{fmtInrExact(ue.night.riderCostPerOrder)}</td>
              </tr>
              <tr className="hover:bg-slate-50/60">
                <td className="py-2 px-4 font-sans text-slate-700">Less: Packaging Cost (Variable, ₹{ue.costInputs.packagingCostPerOrder}/order)</td>
                <td className="py-2 px-4 text-right">-{fmtInrExact(ue.night.packagingCost)}</td>
                <td className="py-2 px-4 text-right">-{fmtInrExact(ue.day.packagingCost)}</td>
                <td className="py-2 px-4 text-right">-{fmtInrExact(ue.combined.packagingCost)}</td>
                <td className="py-2 px-4 text-right">-{fmtInrExact(ue.costInputs.packagingCostPerOrder)}</td>
              </tr>
              <tr className="hover:bg-slate-50/60 font-medium">
                <td className="py-2 px-4 font-sans text-slate-800">Total Variable Cost</td>
                <td className="py-2 px-4 text-right">-{fmtInrExact(ue.night.totalVariableCost)}</td>
                <td className="py-2 px-4 text-right">-{fmtInrExact(ue.day.totalVariableCost)}</td>
                <td className="py-2 px-4 text-right">-{fmtInrExact(ue.combined.totalVariableCost)}</td>
                <td className="py-2 px-4 text-right">{ue.night.orders ? `-${fmtInrExact(ue.night.totalVariableCost / ue.night.orders)}` : '—'}</td>
              </tr>
              <tr className="hover:bg-slate-50/60">
                <td className="py-2 px-4 font-sans text-slate-800">CM Before Fixed Store Overhead</td>
                <td className="py-2 px-4 text-right text-emerald-700 font-semibold">
                  {fmtInrExact(isLit ? ue.night.cmBeforeStoreLiteral : ue.night.cmBeforeStoreAdj)}
                </td>
                <td className="py-2 px-4 text-right text-emerald-700 font-semibold">
                  {fmtInrExact(isLit ? ue.day.cmBeforeStoreLiteral : ue.day.cmBeforeStoreAdj)}
                </td>
                <td className="py-2 px-4 text-right text-emerald-700 font-semibold">
                  {fmtInrExact(isLit ? ue.combined.cmBeforeStoreLiteral : ue.combined.cmBeforeStoreAdj)}
                </td>
                <td className="py-2 px-4 text-right text-emerald-700 font-semibold">
                  {fmtInrExact(isLit ? ue.night.cmBeforeStorePerOrderLiteral : ue.night.cmBeforeStorePerOrderAdj)}
                </td>
              </tr>
              <tr className="hover:bg-slate-50/60">
                <td className="py-2 px-4 font-sans text-slate-700">Less: Fixed Night Store-Night Cost (₹2,300/SN)</td>
                <td className="py-2 px-4 text-right text-rose-700">-{fmtInrExact(ue.night.totalFixedCost)}</td>
                <td className="py-2 px-4 text-right text-slate-400">₹0.00</td>
                <td className="py-2 px-4 text-right text-rose-700">-{fmtInrExact(ue.combined.totalFixedCost)}</td>
                <td className="py-2 px-4 text-right text-rose-700">{ue.night.orders ? `-${fmtInrExact(ue.night.totalFixedCost / ue.night.orders)}` : '—'}</td>
              </tr>
              <tr className="hover:bg-slate-50/60 font-medium">
                <td className="py-2 px-4 font-sans text-slate-800">Total Operating Cost (Variable + Fixed)</td>
                <td className="py-2 px-4 text-right">-{fmtInrExact(ue.night.totalOperatingCost)}</td>
                <td className="py-2 px-4 text-right">-{fmtInrExact(ue.day.totalOperatingCost)}</td>
                <td className="py-2 px-4 text-right">-{fmtInrExact(ue.combined.totalOperatingCost)}</td>
                <td className="py-2 px-4 text-right">{ue.night.orders ? `-${fmtInrExact(ue.night.totalOperatingCost / ue.night.orders)}` : '—'}</td>
              </tr>
              <tr className="bg-navy-900 text-white font-bold">
                <td className="py-3 px-4 font-sans">
                  Contribution Margin ({isLit ? 'Literal cost_sheet.json' : 'Refund-Adjusted'})
                </td>
                <td className={`py-3 px-4 text-right ${nightCm >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{fmtInrExact(nightCm)}</td>
                <td className="py-3 px-4 text-right text-emerald-300">{fmtInrExact(dayCm)}</td>
                <td className="py-3 px-4 text-right text-emerald-300">{fmtInrExact(isLit ? ue.combined.contributionMarginLiteral : ue.combined.contributionMarginAdj)}</td>
                <td className={`py-3 px-4 text-right ${nightCmOrd >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{fmtInrExact(nightCmOrd)}</td>
              </tr>
              <tr className="bg-slate-50 text-slate-600 text-[11px]">
                <td className="py-2 px-4 font-sans">
                  Alternate Basis ({isLit ? 'Refund-Adjusted' : 'Literal cost_sheet.json'})
                </td>
                <td className="py-2 px-4 text-right">
                  {fmtInrExact(isLit ? ue.night.contributionMarginAdj : ue.night.contributionMarginLiteral)}
                </td>
                <td className="py-2 px-4 text-right">
                  {fmtInrExact(isLit ? ue.day.contributionMarginAdj : ue.day.contributionMarginLiteral)}
                </td>
                <td className="py-2 px-4 text-right">
                  {fmtInrExact(isLit ? ue.combined.contributionMarginAdj : ue.combined.contributionMarginLiteral)}
                </td>
                <td className="py-2 px-4 text-right">
                  {fmtInrExact(isLit ? ue.night.cmPerOrderAdj : ue.night.cmPerOrderLiteral)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Delivery Fee Cohort Comparison */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">2. Why Delivery Fee Waivers Drive Night Unprofitability</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Night paid orders collect ₹25.00/order vs Day ₹{ue.dayAvgDeliveryFee.toFixed(2)}/order — waiving the ₹25 fee eliminates a major share of pre-overhead contribution margin.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Night Fee Cohort</th>
                <th className="py-2.5 px-4 font-semibold text-right">Night Orders</th>
                <th className="py-2.5 px-4 font-semibold text-right">Share</th>
                <th className="py-2.5 px-4 font-semibold text-right">Avg Delivery Fee</th>
                <th className="py-2.5 px-4 font-semibold text-right">Total Fees Collected</th>
                <th className="py-2.5 px-4 font-semibold text-right">Pre-Ovh CM/Ord (Adj)</th>
                <th className="py-2.5 px-4 font-semibold text-right">BE Ord/SN (Adj)</th>
                <th className="py-2.5 px-4 font-semibold text-right">BE Ord/SN (Literal)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {ue.feeCohorts.map((f) => (
                <tr key={f.cohort} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-sans font-medium text-slate-900">{f.cohort}</td>
                  <td className="py-2.5 px-4 text-right">{fmtNumber(f.orders)}</td>
                  <td className="py-2.5 px-4 text-right">{fmtPct(f.shareOfNightPct, 1)}</td>
                  <td className="py-2.5 px-4 text-right">{fmtInrExact(f.avgDeliveryFee)}</td>
                  <td className="py-2.5 px-4 text-right">{fmtInrExact(f.totalDeliveryFees)}</td>
                  <td className="py-2.5 px-4 text-right font-semibold text-emerald-700">{fmtInrExact(f.cmBeforeStorePerOrderAdj)}</td>
                  <td className="py-2.5 px-4 text-right font-semibold text-slate-900">{f.breakEvenOrdersPerSnAdj?.toFixed(2) ?? '—'}</td>
                  <td className="py-2.5 px-4 text-right text-slate-600">{f.breakEvenOrdersPerSnLiteral?.toFixed(2) ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 7 Visualisations Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Chart 1: Night vs Day CM / Order */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">Chart 1. Night vs Day Contribution Margin per Order</h3>
          <p className="text-xs text-slate-500 mb-4">Fixed store-night overhead applies strictly to Night orders (₹0 on Day).</p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cmCompareData} barSize={58}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="segment" tick={{ fontSize: 12, fill: '#334155' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `₹${v}`} />
                <ReferenceLine y={0} stroke="#475569" />
                <Tooltip formatter={(v) => fmtInrExact(Number(v ?? 0))} />
                <Bar dataKey="cmPerOrder" name="CM / Order (₹)" radius={[4, 4, 0, 0]}>
                  {cmCompareData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.cmPerOrder >= 0 ? '#16a34a' : '#dc2626'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Revenue vs Costs */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">Chart 2. Net Revenue vs Operating Costs</h3>
          <p className="text-xs text-slate-500 mb-4">Stacked Rider, Packaging, and Fixed Night Store Overhead vs Net Revenue.</p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revVsCostData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="segment" tick={{ fontSize: 12, fill: '#334155' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => fmtInr(v)} />
                <Tooltip formatter={(v) => fmtInrExact(Number(v ?? 0))} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="NetRevenue" name="Net Revenue" fill="#2563eb" radius={[3, 3, 0, 0]} />
                <Bar dataKey="RiderCost" name="Rider Cost" fill="#0f172a" stackId="cost" />
                <Bar dataKey="PackagingCost" name="Packaging" fill="#64748b" stackId="cost" />
                <Bar dataKey="FixedOverhead" name="Store Overhead" fill="#dc2626" stackId="cost" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 3: City-Wise Profitability */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">Chart 3. City-Wise Profitability (Night vs Day CM / Order)</h3>
          <p className="text-xs text-slate-500 mb-4">Night fixed overhead attributed strictly to each city&apos;s own night-enabled stores.</p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cityChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="city" tick={{ fontSize: 12, fill: '#334155' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `₹${v}`} />
                <ReferenceLine y={0} stroke="#475569" />
                <Tooltip formatter={(v) => fmtInrExact(Number(v ?? 0))} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="NightCmPerOrd" name="Night CM/Order (₹)" fill="#dc2626" radius={[3, 3, 0, 0]} />
                <Bar dataKey="DayCmPerOrd" name="Day CM/Order (₹)" fill="#2563eb" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 4: Store-Wise Profitability */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">Chart 4. Store-Wise Night Contribution Margin</h3>
          <p className="text-xs text-slate-500 mb-4">All {ue.stores.length} night-enabled dark stores sorted worst to best (INR).</p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={storeChartData} margin={{ bottom: 18 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="storeId" tick={{ fontSize: 9.5, fill: '#475569' }} angle={-35} textAnchor="end" interval={0} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => fmtInr(v)} />
                <ReferenceLine y={0} stroke="#475569" />
                <Tooltip formatter={(v) => fmtInrExact(Number(v ?? 0))} />
                <Bar dataKey="cm" name="Night CM (₹)" radius={[3, 3, 0, 0]}>
                  {storeChartData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.cm >= 0 ? '#16a34a' : '#dc2626'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 5: Rider Cost by Hour */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">Chart 5. Rider Cost by Hour &amp; Hourly CM / Order (IST)</h3>
          <p className="text-xs text-slate-500 mb-4">Sourced from cost_rider_by_hour.csv (₹58 peak at 00:00–03:59 vs ₹34 daytime).</p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={snapshot.hourlyMetrics}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="hourLabel" tick={{ fontSize: 10, fill: '#64748b' }} interval={1} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `₹${v}`} />
                <ReferenceLine y={0} stroke="#475569" />
                <Tooltip formatter={(v) => fmtInrExact(Number(v ?? 0))} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="cmPerOrder" name="CM / Order (₹)" fill="#2563eb" radius={[2, 2, 0, 0]} />
                <Line type="stepAfter" dataKey="riderCostUnit" name="Rider Payout (₹)" stroke="#7c3aed" strokeWidth={2.2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 6: Break-Even Analysis */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">Chart 6. Break-Even Sensitivity Curve (Total Night CM)</h3>
          <p className="text-xs text-slate-500 mb-4">Total Night CM across volume scenarios (orders per store-night), zero-line marks break-even.</p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sensitivityChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="x" tick={{ fontSize: 11, fill: '#475569' }} label={{ value: 'Orders / Store-Night', position: 'insideBottom', offset: -2, fontSize: 10, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => fmtInr(v)} />
                <ReferenceLine y={0} stroke="#0f172a" strokeWidth={1.5} />
                <ReferenceLine x={ue.breakEven.currentOrdersPerStoreNight} stroke="#dc2626" strokeDasharray="4 4" label={{ value: 'Current', fill: '#dc2626', fontSize: 10, position: 'insideTopRight' }} />
                {beOrders !== null && (
                  <ReferenceLine x={beOrders} stroke="#16a34a" strokeDasharray="4 4" label={{ value: 'BE', fill: '#16a34a', fontSize: 10, position: 'insideTopLeft' }} />
                )}
                <Tooltip formatter={(v) => fmtInrExact(Number(v ?? 0))} labelFormatter={(l) => `${l} orders / store-night`} />
                <Area type="monotone" dataKey="totalCm" name="Projected Night CM (₹)" stroke="#2563eb" fill="#dbeafe" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Chart 7: Weekly Profitability Trends (Full Width) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-slate-900">Chart 7. Weekly Post-Launch Night Profitability Trend</h3>
        <p className="text-xs text-slate-500 mb-4">Weekly Night Contribution Margin (INR) vs Orders per Store-Night across all {ue.weekly.length} post-launch weeks.</p>
        <div className="h-[270px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={weeklyChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#475569' }} />
              <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => fmtInr(v)} />
              <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#64748b' }} />
              <ReferenceLine yAxisId="left" y={0} stroke="#475569" />
              <Tooltip
                formatter={(v, name) =>
                  name === 'Orders / Store-Night' ? Number(v ?? 0).toFixed(2) : fmtInrExact(Number(v ?? 0))
                }
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar yAxisId="left" dataKey="NightCm" name="Night CM (₹)" fill="#dc2626" radius={[3, 3, 0, 0]} />
              <Line yAxisId="right" type="monotone" dataKey="OrdersPerSN" name="Orders / Store-Night" stroke="#2563eb" strokeWidth={2.2} dot={{ r: 3 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Section 4: City-Wise Profitability & Break-Even Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">3. City-Wise Night &amp; Day Profitability and Break-Even</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Rank</th>
                <th className="py-2.5 px-4 font-semibold">City</th>
                <th className="py-2.5 px-4 font-semibold text-right">Night Ord</th>
                <th className="py-2.5 px-4 font-semibold text-right">Store-Nights</th>
                <th className="py-2.5 px-4 font-semibold text-right">Ord/SN</th>
                <th className="py-2.5 px-4 font-semibold text-right">BE Ord/SN</th>
                <th className="py-2.5 px-4 font-semibold text-right">Add. Needed</th>
                <th className="py-2.5 px-4 font-semibold text-right">Night Fixed Ovh</th>
                <th className="py-2.5 px-4 font-semibold text-right">Night CM</th>
                <th className="py-2.5 px-4 font-semibold text-right">Night CM/Ord</th>
                <th className="py-2.5 px-4 font-semibold text-right">Day CM</th>
                <th className="py-2.5 px-4 font-semibold text-right">Day CM/Ord</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {ue.cities.map((c) => {
                const nCm = isLit ? c.nightCmLiteral : c.nightCmAdj;
                const nCmOrd = isLit ? c.nightCmPerOrderLiteral : c.nightCmPerOrderAdj;
                const be = isLit ? c.breakEvenOrdersPerSnLiteral : c.breakEvenOrdersPerSnAdj;
                const add = isLit ? c.additionalOrdersNeededPerSnLiteral : c.additionalOrdersNeededPerSnAdj;
                return (
                  <tr key={c.city} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 text-slate-500">#{c.nightProfitRank}</td>
                    <td className="py-2.5 px-4 font-sans font-semibold text-slate-900">{c.city}</td>
                    <td className="py-2.5 px-4 text-right">{fmtNumber(c.nightOrders)}</td>
                    <td className="py-2.5 px-4 text-right">{fmtNumber(c.storeNights)}</td>
                    <td className="py-2.5 px-4 text-right font-semibold">{c.ordersPerStoreNight.toFixed(2)}</td>
                    <td className="py-2.5 px-4 text-right">{be?.toFixed(2) ?? '—'}</td>
                    <td className={`py-2.5 px-4 text-right font-semibold ${add !== null && add <= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {add !== null ? `${add > 0 ? '+' : ''}${add.toFixed(2)}` : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right text-slate-600">{fmtInr(c.nightFixedOverhead)}</td>
                    <td className={`py-2.5 px-4 text-right font-bold ${nCm >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{fmtInrExact(nCm)}</td>
                    <td className={`py-2.5 px-4 text-right font-bold ${nCmOrd >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{fmtInrExact(nCmOrd)}</td>
                    <td className="py-2.5 px-4 text-right text-emerald-700">{fmtInrExact(isLit ? c.dayCmLiteral : c.dayCmAdj)}</td>
                    <td className="py-2.5 px-4 text-right text-emerald-700">{fmtInrExact(isLit ? c.dayCmPerOrderLiteral : c.dayCmPerOrderAdj)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 5: Store-Wise Profitability Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">4. Store-Wise Night Profitability Ranking</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {ue.bestStore && ue.worstStore
                ? `Best: ${ue.bestStore.storeId} (${ue.bestStore.city}, ${fmtInrExact(isLit ? ue.bestStore.nightCmLiteral : ue.bestStore.nightCmAdj)}) · Worst: ${ue.worstStore.storeId} (${ue.worstStore.city}, ${fmtInrExact(isLit ? ue.worstStore.nightCmLiteral : ue.worstStore.nightCmAdj)})`
                : `${ue.stores.length} night-enabled stores.`}
              {' · '}
              {ue.dayOnlyStoresCount} day-only stores carry ₹0 night overhead.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={storeSearch}
                onChange={(e) => setStoreSearch(e.target.value)}
                placeholder="Filter store or city..."
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-blue-500 w-44"
              />
            </div>
            <select
              value={storeSort}
              onChange={(e) => setStoreSort(e.target.value as 'worst' | 'best' | 'orders')}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-blue-500"
            >
              <option value="worst">Worst CM First</option>
              <option value="best">Best CM First</option>
              <option value="orders">Highest Orders</option>
            </select>
          </div>
        </div>
        <div className="overflow-x-auto max-h-[420px]">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 sticky top-0">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Rank</th>
                <th className="py-2.5 px-4 font-semibold">Store ID</th>
                <th className="py-2.5 px-4 font-semibold">City</th>
                <th className="py-2.5 px-4 font-semibold text-right">Orders</th>
                <th className="py-2.5 px-4 font-semibold text-right">Ord/Night</th>
                <th className="py-2.5 px-4 font-semibold text-right">BE Ord/N</th>
                <th className="py-2.5 px-4 font-semibold text-right">Zero-Ord SN</th>
                <th className="py-2.5 px-4 font-semibold text-right">Net Rev</th>
                <th className="py-2.5 px-4 font-semibold text-right">Fixed Ovh</th>
                <th className="py-2.5 px-4 font-semibold text-right">Night CM</th>
                <th className="py-2.5 px-4 font-semibold text-right">CM / Order</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {filteredStores.map((st) => {
                const sCm = isLit ? st.nightCmLiteral : st.nightCmAdj;
                const sCmOrd = isLit ? st.nightCmPerOrderLiteral : st.nightCmPerOrderAdj;
                return (
                  <tr key={st.storeId} className="hover:bg-slate-50/70">
                    <td className="py-2 px-4 text-slate-500">#{st.profitRank}</td>
                    <td className="py-2 px-4 font-semibold text-slate-900">{st.storeId}</td>
                    <td className="py-2 px-4 font-sans text-slate-700">{st.city}</td>
                    <td className="py-2 px-4 text-right">{fmtNumber(st.nightOrders)}</td>
                    <td className="py-2 px-4 text-right">{st.ordersPerNight.toFixed(2)}</td>
                    <td className="py-2 px-4 text-right text-slate-600">{st.breakEvenOrdersPerNightAdj?.toFixed(2) ?? '—'}</td>
                    <td className={`py-2 px-4 text-right ${st.zeroOrderNights > 0 ? 'text-rose-700 font-semibold' : 'text-slate-400'}`}>
                      {st.zeroOrderNights}
                    </td>
                    <td className="py-2 px-4 text-right">{fmtInr(isLit ? st.nightNetRevenueLiteral : st.nightNetRevenueAdj)}</td>
                    <td className="py-2 px-4 text-right text-slate-600">{fmtInr(st.nightFixedOverhead)}</td>
                    <td className={`py-2 px-4 text-right font-semibold ${sCm >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{fmtInrExact(sCm)}</td>
                    <td className={`py-2 px-4 text-right font-semibold ${sCmOrd >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {st.nightOrders > 0 ? fmtInrExact(sCmOrd) : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 6: Break-Even Sensitivity Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">5. Break-Even &amp; Volume Sensitivity Matrix</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Total Night CM across simulated orders per store-night holding current basket economics and ₹{ue.costInputs.nightStoreCostPerStoreNight.toLocaleString('en-IN')} store-night cost constant.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Scenario</th>
                <th className="py-2.5 px-4 font-semibold text-right">Orders / Store-Night</th>
                <th className="py-2.5 px-4 font-semibold text-right">Projected Night Orders</th>
                <th className="py-2.5 px-4 font-semibold text-right">Total Night CM (Adj)</th>
                <th className="py-2.5 px-4 font-semibold text-right">CM / Order (Adj)</th>
                <th className="py-2.5 px-4 font-semibold text-right">Total Night CM (Literal)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {ue.breakEven.sensitivity.map((s) => (
                <tr
                  key={s.label}
                  className={s.label.includes('Current') ? 'bg-amber-50/60' : s.label.includes('BE') ? 'bg-emerald-50/50' : 'hover:bg-slate-50/70'}
                >
                  <td className="py-2 px-4 font-sans font-medium text-slate-900">{s.label}</td>
                  <td className="py-2 px-4 text-right">{s.ordersPerStoreNight.toFixed(2)}</td>
                  <td className="py-2 px-4 text-right">{fmtNumber(s.projectedNightOrders)}</td>
                  <td className={`py-2 px-4 text-right font-semibold ${s.totalNightCmAdj >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {fmtInrExact(s.totalNightCmAdj)}
                  </td>
                  <td className={`py-2 px-4 text-right ${s.cmPerOrderAdj >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {fmtInrExact(s.cmPerOrderAdj)}
                  </td>
                  <td className={`py-2 px-4 text-right ${s.totalNightCmLiteral >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {fmtInrExact(s.totalNightCmLiteral)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 7: Validation & Unresolved Issues */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">6. Calculation Validation &amp; Cross-Check Audit</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Every total is reconciled across segments, cities, stores, weeks, MySQL 8 queries, and independent Python 3.11 recalculation.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 font-semibold">ID</th>
                <th className="py-2.5 px-4 font-semibold">Metric &amp; Formula</th>
                <th className="py-2.5 px-4 font-semibold text-right">App Value</th>
                <th className="py-2.5 px-4 font-semibold text-right">Reference</th>
                <th className="py-2.5 px-4 font-semibold text-right">Diff</th>
                <th className="py-2.5 px-4 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ue.validationChecks.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-mono text-slate-500">{v.id}</td>
                  <td className="py-2.5 px-4">
                    <div className="font-semibold text-slate-900">{v.metric}</div>
                    <div className="text-[11px] font-mono text-slate-500 mt-0.5">{v.formula}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{v.notes}</div>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">{v.appValue}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">{v.sqlReference}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">{v.difference}</td>
                  <td className="py-2.5 px-4">
                    <StatusText status={v.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 8: Unresolved Assumptions & Major Cost Drivers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">7. Major Night Cost Drivers</h3>
          <div className="divide-y divide-slate-100">
            {ue.costDrivers.map((d) => (
              <div key={d.driver} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">{d.driver}</span>
                  <span className="text-xs font-mono tabular-nums font-bold text-slate-900">
                    {fmtInrExact(d.amountInr)} ({d.shareOfOpCostPct.toFixed(1)}%)
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  {fmtInrExact(d.perNightOrder)}/night order · {d.explanation}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">8. Unresolved Issues &amp; Data Limitations</h3>
          <div className="divide-y divide-slate-100">
            {ue.unresolvedIssues.map((u) => (
              <div key={u.area} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">{u.area}</span>
                  <span className="text-[11px] font-medium text-amber-700 capitalize">{u.severity}</span>
                </div>
                <p className="text-[11px] text-slate-600 mt-1">{u.issue}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">Impact: {u.impact}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Business Explanation */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Executive Business Explanation &amp; Path to Profitability</h3>
        {ue.businessExplanation.whyParagraphs.map((p, idx) => (
          <p key={idx} className="text-xs text-slate-700 leading-relaxed max-w-4xl">{p}</p>
        ))}
        <div className="pt-2 grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-slate-100">
          {ue.businessExplanation.levers.map((l) => (
            <div key={l.lever} className="space-y-1">
              <div className="text-xs font-semibold text-slate-900">{l.lever}</div>
              <p className="text-[11px] text-slate-600 leading-relaxed">{l.evidence}</p>
              <p className="text-[11px] font-medium text-blue-700">{l.estimatedImpact}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
