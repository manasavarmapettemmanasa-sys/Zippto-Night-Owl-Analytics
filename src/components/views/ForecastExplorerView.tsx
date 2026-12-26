import { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Search,
  ChevronLeft,
  ChevronRight,
  FileText,
  FileSpreadsheet,
  FileJson,
  FileCode2,
  RotateCcw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  LineChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  BarChart,
  Bar,
  ReferenceLine,
  Cell,
} from 'recharts';
import {
  AnalyticsSnapshotResponse,
  DashboardFilters,
  ExplorerResponse,
} from '../../../shared/types';
import { fmtInr, fmtInrExact, fmtNumber, fmtPct } from '../../utils/format';
import { downloadCfoPdfReport, downloadForecastPdfReport } from '../../utils/pdfReport';
import { EmptyDatasetCallout, KpiCard, SectionTitle, StatusText } from '../UiPrimitives';

interface Props {
  snapshot: AnalyticsSnapshotResponse;
  filters: DashboardFilters;
  onUploadClick: () => void;
}

type SubTab = 'forecasts' | 'simulator' | 'history' | 'cities' | 'validation' | 'explorer';

function buildQueryFromFilters(f: DashboardFilters): string {
  const p = new URLSearchParams();
  if (f.city && f.city !== 'all') p.set('city', f.city);
  if (f.week && f.week !== 'all') p.set('week', f.week);
  if (f.orderType && f.orderType !== 'all') p.set('orderType', f.orderType);
  if (f.experimentGroup && f.experimentGroup !== 'all') p.set('experimentGroup', f.experimentGroup);
  if (f.dateFrom) p.set('dateFrom', f.dateFrom);
  if (f.dateTo) p.set('dateTo', f.dateTo);
  const s = p.toString();
  return s ? `?${s}` : '';
}

const CITY_COLORS: Record<string, string> = {
  Bengaluru: '#2563eb',
  Mumbai: '#7c3aed',
  Gurugram: '#d97706',
  Hyderabad: '#059669',
};

export function ForecastExplorerView({ snapshot, filters, onUploadClick }: Props) {
  const [subTab, setSubTab] = useState<SubTab>('forecasts');
  const [modelPick, setModelPick] = useState<'ma3' | 'ses_05' | 'linear'>('ma3');
  const [storeSearch, setStoreSearch] = useState('');
  const [storeSort, setStoreSort] = useState<'worst' | 'best' | 'orders'>('worst');

  // Interactive Scenario Simulator state
  const [orderChangePct, setOrderChangePct] = useState(0);
  const [riderChangePct, setRiderChangePct] = useState(0);
  const [aovChangePct, setAovChangePct] = useState(0);
  const [deliveryFee, setDeliveryFee] = useState<number | null>(null);
  const [freeDeliverySharePct, setFreeDeliverySharePct] = useState(100);
  const [closeWorstStores, setCloseWorstStores] = useState(0);
  const [discountPct, setDiscountPct] = useState<number | null>(null);
  const [refundPct, setRefundPct] = useState<number | null>(null);
  const [pkgCost, setPkgCost] = useState<number | null>(null);

  // Order Explorer state (preserved)
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [explorer, setExplorer] = useState<ExplorerResponse | null>(null);
  const [loadingExp, setLoadingExp] = useState(false);

  const fr = snapshot.forecastReport;
  const qs = buildQueryFromFilters(filters);

  // Initialize simulator defaults cleanly from real baseline once loaded
  useEffect(() => {
    if (fr?.baselineUnitParams) {
      setDeliveryFee(fr.baselineUnitParams.baselineAvgDeliveryFee);
      setFreeDeliverySharePct(0);
      setDiscountPct(Number(fr.baselineUnitParams.baselineDiscountPctOfGmv.toFixed(2)));
      setRefundPct(Number(fr.baselineUnitParams.baselineRefundPctOfGmv.toFixed(2)));
      setPkgCost(fr.baselineUnitParams.packagingCostPerOrder);
      setModelPick(fr.championModelId);
    }
  }, [fr?.available, fr?.baselineUnitParams?.baselineOrders]);

  useEffect(() => {
    if (snapshot.status !== 'ready' || subTab !== 'explorer') return;
    const params = new URLSearchParams();
    if (filters.city && filters.city !== 'all') params.set('city', filters.city);
    if (filters.week && filters.week !== 'all') params.set('week', filters.week);
    if (filters.orderType && filters.orderType !== 'all') params.set('orderType', filters.orderType);
    if (filters.experimentGroup && filters.experimentGroup !== 'all') params.set('experimentGroup', filters.experimentGroup);
    if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
    if (filters.dateTo) params.set('dateTo', filters.dateTo);
    if (search.trim()) params.set('search', search.trim());
    params.set('page', String(page));
    params.set('pageSize', '25');

    setLoadingExp(true);
    fetch(`/api/explorer?${params.toString()}`)
      .then((r) => r.json())
      .then((d: ExplorerResponse) => setExplorer(d))
      .catch(() => setExplorer(null))
      .finally(() => setLoadingExp(false));
  }, [snapshot.status, subTab, filters, search, page]);

  // Live Interactive Scenario calculation
  const simResult = useMemo(() => {
    if (!fr?.available) return null;
    const bp = fr.baselineUnitParams;
    const maxClose = Math.max(0, bp.storesOrderedWorstFirst.length - 1);
    const closeN = Math.max(0, Math.min(closeWorstStores, maxClose));
    const kept = bp.storesOrderedWorstFirst.slice(closeN);
    const activeStores = kept.length;
    const storeNights = activeStores * bp.daysInHorizon;

    let baseOrd = 0;
    let baseGmv = 0;
    let baseRider = 0;
    for (const st of kept) {
      baseOrd += st.orders8w;
      baseGmv += st.gmv8w;
      baseRider += st.rider8w;
    }

    const orders = baseOrd * (1 + orderChangePct / 100);
    const gmv = baseGmv * (1 + orderChangePct / 100) * (1 + aovChangePct / 100);
    const dPct = (discountPct ?? bp.baselineDiscountPctOfGmv) / 100;
    const rPct = (refundPct ?? bp.baselineRefundPctOfGmv) / 100;
    const disc = gmv * dPct;
    const refs = gmv * rPct;

    const effBaseFee = deliveryFee ?? bp.baselineAvgDeliveryFee;
    const effectiveAvgFee = effBaseFee * (1 - freeDeliverySharePct / 100);
    const fees = orders * effectiveAvgFee;

    const rider = baseRider * (1 + orderChangePct / 100) * (1 + riderChangePct / 100);
    const pkg = orders * (pkgCost ?? bp.packagingCostPerOrder);
    const fixedOvh = storeNights * bp.storeNightOverhead;
    const totalCost = rider + pkg + fixedOvh;

    const nrAdj = bp.grossMarginPct * Math.max(0, gmv - refs - disc) + fees;
    const nrLit = bp.grossMarginPct * Math.max(0, gmv - disc) + fees;
    const cmAdj = nrAdj - totalCost;
    const cmLit = nrLit - totalCost;

    const baselineCmAdj = fr.scenarios[0]?.cmAdj ?? 0;
    return {
      activeStores,
      storeNights,
      orders: Math.round(orders),
      ordersPerSn: storeNights > 0 ? orders / storeNights : 0,
      gmv,
      disc,
      refs,
      fees,
      effectiveAvgFee,
      rider,
      pkg,
      fixedOvh,
      totalCost,
      nrAdj,
      cmAdj,
      cmLit,
      cmPerOrdAdj: orders > 0 ? cmAdj / orders : 0,
      deltaVsBase: cmAdj - baselineCmAdj,
      profitable: cmAdj >= 0,
    };
  }, [fr, orderChangePct, riderChangePct, aovChangePct, deliveryFee, freeDeliverySharePct, closeWorstStores, discountPct, refundPct, pkgCost]);

  const applyPreset = (id: string) => {
    if (!fr) return;
    const bp = fr.baselineUnitParams;
    const half = Math.floor(bp.activeStores / 2);
    // Reset first
    setOrderChangePct(0);
    setRiderChangePct(0);
    setAovChangePct(0);
    setDeliveryFee(bp.baselineAvgDeliveryFee);
    setFreeDeliverySharePct(0);
    setCloseWorstStores(0);
    setDiscountPct(Number(bp.baselineDiscountPctOfGmv.toFixed(2)));
    setRefundPct(Number(bp.baselineRefundPctOfGmv.toFixed(2)));
    setPkgCost(bp.packagingCostPerOrder);

    if (id === 'B') setOrderChangePct(10);
    if (id === 'C') setOrderChangePct(20);
    if (id === 'D') setOrderChangePct(30);
    if (id === 'E') setRiderChangePct(-10);
    if (id === 'F') {
      setDeliveryFee(bp.controlDeliveryFee);
      setFreeDeliverySharePct(0);
    }
    if (id === 'G') {
      setOrderChangePct(-5);
      setAovChangePct(15);
    }
    if (id === 'H') setCloseWorstStores(half);
    if (id === 'I') {
      setDeliveryFee(bp.controlDeliveryFee);
      setFreeDeliverySharePct(bp.targetedFreeDeliverySharePct);
    }
    if (id === 'J') {
      setDeliveryFee(bp.controlDeliveryFee);
      setFreeDeliverySharePct(0);
      setCloseWorstStores(half);
    }
  };

  const filteredStores = useMemo(() => {
    if (!fr) return [];
    const term = storeSearch.trim().toLowerCase();
    const list = fr.storeForecasts.filter(
      (s) => !term || s.storeId.toLowerCase().includes(term) || s.city.toLowerCase().includes(term)
    );
    if (storeSort === 'best') return [...list].sort((a, b) => b.forecast8wCmAdj - a.forecast8wCmAdj);
    if (storeSort === 'orders') return [...list].sort((a, b) => b.forecast8wOrders - a.forecast8wOrders);
    return [...list].sort((a, b) => a.forecast8wCmAdj - b.forecast8wCmAdj);
  }, [fr, storeSearch, storeSort]);

  const exportBtnClass =
    'inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer';

  if (snapshot.status !== 'ready' || !fr || !fr.available) {
    return (
      <div className="space-y-6">
        <SectionTitle
          title="Forecasting, Scenarios & Order Explorer"
          subtitle="Historical 16-week trends, chronological out-of-sample forecasts, interactive profitability simulator, and paginated cleaned-order explorer."
        />
        <EmptyDatasetCallout onUploadClick={onUploadClick} />
      </div>
    );
  }

  const h4 = fr.horizons.find((h) => h.horizonWeeks === 4);
  const h8 = fr.horizons.find((h) => h.horizonWeeks === 8);
  const h12 = fr.horizons.find((h) => h.horizonWeeks === 12);
  const bestScen = fr.scenarios.find((s) => s.id === fr.bestScenarioId);
  const worstScen = fr.scenarios.find((s) => s.id === fr.worstScenarioId);
  const citiesInSeries = Object.keys(fr.cityWeeklyTrends[0] ?? {}).filter((k) => k !== 'weekLabel' && k !== 'weekStart');

  // Timeline series with selected model & shaded PI width
  const timelineChartData = fr.timelineSeries.map((pt) => {
    const picked = modelPick === 'ma3' ? pt.ma3Forecast : modelPick === 'ses_05' ? pt.sesForecast : pt.linearForecast;
    const piBase = pt.ci95Low;
    const piWidth = pt.ci95Low !== null && pt.ci95High !== null ? pt.ci95High - pt.ci95Low : null;
    return {
      ...pt,
      selectedForecast: picked,
      piBase,
      piWidth,
    };
  });

  const tabs: { id: SubTab; label: string }[] = [
    { id: 'forecasts', label: 'Demand & P&L Forecasts' },
    { id: 'simulator', label: 'Scenario Simulator' },
    { id: 'history', label: 'Historical 16 Weeks' },
    { id: 'cities', label: 'City & Store Plan' },
    { id: 'validation', label: 'Validation & Accuracy' },
    { id: 'explorer', label: 'Order Explorer' },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Export Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <SectionTitle
          title="Forecasting & Business Scenario Analysis"
          subtitle={`Historical: ${fr.dateFrom} to ${fr.dateTo} (${fr.preLaunchWeeks} pre + ${fr.postLaunchWeeks} post wks) · Champion: ${fr.championModelName}`}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => downloadForecastPdfReport(snapshot)} className={exportBtnClass}>
            <FileText className="w-3.5 h-3.5 text-rose-600" />
            PDF
          </button>
          <a href={`/api/export/forecast-xlsx${qs}`} className={exportBtnClass}>
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            Excel
          </a>
          <a href={`/api/export/forecast-csv${qs}`} className={exportBtnClass}>
            <Download className="w-3.5 h-3.5 text-blue-600" />
            CSV
          </a>
          <a href={`/api/export/forecast-json${qs}`} className={exportBtnClass}>
            <FileJson className="w-3.5 h-3.5 text-indigo-600" />
            JSON
          </a>
          <a href={`/api/export/forecast-sql${qs}`} className={exportBtnClass}>
            <FileCode2 className="w-3.5 h-3.5 text-slate-600" />
            SQL
          </a>
          <a href={`/api/export/forecast-md${qs}`} className={exportBtnClass}>
            <FileText className="w-3.5 h-3.5 text-amber-600" />
            Methodology
          </a>
        </div>
      </div>

      {/* Clear Distinction Strip: Historical vs Forecast vs Hypothetical */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="font-semibold text-slate-900">1. Historical Facts</div>
          <p className="text-slate-500 mt-0.5">Actual cleaned orders (W1–W8 pre-launch, W9–W16 post-launch).</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="font-semibold text-blue-700">2. Model Forecasts</div>
          <p className="text-slate-500 mt-0.5">Out-of-sample validated projections (F+1..F+12) with 95% PIs.</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="font-semibold text-indigo-700">3. Hypothetical Scenarios</div>
          <p className="text-slate-500 mt-0.5">What-if operational simulations (Scenarios B–J &amp; Simulator).</p>
        </div>
      </div>

      {/* Strategic Recommendation Banner */}
      <div className="bg-slate-900 text-white rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">Strategic Turnaround Answer</div>
          <div className="text-base font-semibold">{fr.strategicRecommendation.headline}</div>
          <p className="text-xs text-slate-300 leading-relaxed">{fr.strategicRecommendation.growthAnswer}</p>
        </div>
        <div className="shrink-0 text-right font-mono tabular-nums">
          <div className="text-[11px] text-slate-400">Best Scenario ({bestScen?.code})</div>
          <div className="text-xl font-bold text-emerald-400">{bestScen ? fmtInrExact(bestScen.cmAdj) : '—'}</div>
          <div className="text-[11px] text-slate-400">vs Baseline {fmtInrExact(fr.scenarios[0]?.cmAdj ?? 0)}</div>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3.5 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
              subTab === t.id
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: DEMAND & P&L FORECASTS */}
      {subTab === 'forecasts' && (
        <div className="space-y-6">
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <KpiCard
              label="Next 4 Weeks (Forecast)"
              value={h4 ? fmtNumber(h4.forecastOrders) : '—'}
              subtext={h4 ? `95% PI: [${fmtNumber(h4.ci95LowOrders)}, ${fmtNumber(h4.ci95HighOrders)}] · CM ${fmtInr(h4.cmAdj)}` : ''}
              tone="accent"
            />
            <KpiCard
              label="Next 8 Weeks (Forecast)"
              value={h8 ? fmtNumber(h8.forecastOrders) : '—'}
              subtext={h8 ? `${h8.ordersPerStoreNight} ord/SN · CM ${fmtInr(h8.cmAdj)}` : ''}
              tone="accent"
            />
            <KpiCard
              label="Next 12 Weeks (Forecast)"
              value={h12 ? fmtNumber(h12.forecastOrders) : '—'}
              subtext={h12 ? `95% PI: [${fmtNumber(h12.ci95LowOrders)}, ${fmtNumber(h12.ci95HighOrders)}]` : ''}
            />
            <KpiCard
              label="8-Week Forecast CM (Adj)"
              value={h8 ? fmtInr(h8.cmAdj) : '—'}
              subtext={h8 ? `Literal basis: ${fmtInr(h8.cmLiteral)} · Status quo unprofitable` : ''}
              tone={(h8?.cmAdj ?? -1) >= 0 ? 'positive' : 'negative'}
            />
          </div>

          {/* Chart Row 1: Historical vs Forecast + Revenue/Cost Forecast */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Historical vs Forecast Night Orders</h3>
                  <p className="text-xs text-slate-500">Solid = Actual (W9–W16) · Dashed = Forecast (F+1..F+12) · Shaded = 95% PI</p>
                </div>
                <div className="inline-flex border border-slate-200 rounded-lg p-0.5 bg-slate-50">
                  {(
                    [
                      { id: 'ma3', label: 'MA(3)' },
                      { id: 'ses_05', label: 'SES' },
                      { id: 'linear', label: 'Linear' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setModelPick(m.id)}
                      className={`px-2 py-1 text-[11px] font-medium rounded-md cursor-pointer ${
                        modelPick === m.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="h-[270px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={timelineChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} domain={['auto', 'auto']} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Area type="monotone" dataKey="piBase" stackId="pi" stroke="none" fill="transparent" legendType="none" connectNulls />
                    <Area type="monotone" dataKey="piWidth" stackId="pi" name="95% Prediction Band" stroke="none" fill="#6366f1" fillOpacity={0.14} connectNulls />
                    <Line type="monotone" dataKey="actualNightOrders" name="Actual Orders" stroke="#0c162b" strokeWidth={2.5} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="selectedForecast" name={`Forecast (${modelPick.toUpperCase()})`} stroke="#2563eb" strokeDasharray="5 5" strokeWidth={2.3} dot={{ r: 2.5 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900">Weekly Revenue, Total Cost &amp; CM Forecast (₹)</h3>
              <p className="text-xs text-slate-500 mb-3">Status-quo projection (F+1..F+12): costs exceed net revenue every week.</p>
              <div className="h-[270px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={fr.timelineSeries.filter((p) => p.isForecast)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `₹${(Number(v) / 100000).toFixed(1)}L`} />
                    <ReferenceLine y={0} stroke="#0f172a" />
                    <Tooltip formatter={(v) => fmtInrExact(Number(v ?? 0))} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="forecastTotalCost" name="Total Operating Cost" fill="#cbd5e1" radius={[3, 3, 0, 0]} />
                    <Line type="monotone" dataKey="forecastNetRevenueAdj" name="Net Revenue (Adj)" stroke="#2563eb" strokeWidth={2.2} dot={{ r: 2 }} />
                    <Line type="monotone" dataKey="forecastCmAdj" name="Contribution Margin (Adj)" stroke="#e11d48" strokeWidth={2.2} dot={{ r: 2 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* 4/8/12-Week Horizon Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Profitability Forecast Summary (4, 8 &amp; 12 Weeks Ahead)</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Horizon</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Forecast Orders</th>
                    <th className="py-2.5 px-3 font-semibold text-right">95% PI Range</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Net Rev (Adj)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Rider Cost</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Packaging</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Fixed Ovh</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Refunds</th>
                    <th className="py-2.5 px-3 font-semibold text-right">CM (Adj)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">CM (Literal)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {fr.horizons.map((h) => (
                    <tr key={h.horizonWeeks} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-sans font-semibold text-slate-900">Next {h.horizonWeeks} Weeks</td>
                      <td className="py-2.5 px-3 text-right">{fmtNumber(h.forecastOrders)}</td>
                      <td className="py-2.5 px-3 text-right text-slate-500">[{fmtNumber(h.ci95LowOrders)}, {fmtNumber(h.ci95HighOrders)}]</td>
                      <td className="py-2.5 px-3 text-right">{fmtInr(h.netRevenueAdj)}</td>
                      <td className="py-2.5 px-3 text-right">{fmtInr(h.riderCost)}</td>
                      <td className="py-2.5 px-3 text-right">{fmtInr(h.packagingCost)}</td>
                      <td className="py-2.5 px-3 text-right">{fmtInr(h.fixedOverhead)}</td>
                      <td className="py-2.5 px-3 text-right text-amber-700">{fmtInr(h.refundsGmv)}</td>
                      <td className={`py-2.5 px-3 text-right font-bold ${h.cmAdj >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{fmtInr(h.cmAdj)}</td>
                      <td className={`py-2.5 px-3 text-right ${h.cmLiteral >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{fmtInr(h.cmLiteral)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Chart Row 2: City-Wise Forecast & Store Performance Forecast */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900">City-Wise Night Demand Forecast</h3>
              <p className="text-xs text-slate-500 mb-3">4-, 8-, and 12-week MA(3) order projections per city.</p>
              <div className="h-[270px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={fr.cityForecasts}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="city" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip formatter={(v) => fmtNumber(Number(v ?? 0))} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="forecast4wOrders" name="4-Week" fill="#93c5fd" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="forecast8wOrders" name="8-Week" fill="#2563eb" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="forecast12wOrders" name="12-Week" fill="#0c162b" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900">Store Performance Forecast (8-Week CM, ₹)</h3>
              <p className="text-xs text-slate-500 mb-3">All {fr.storeForecasts.length} night-enabled stores ranked worst to best.</p>
              <div className="h-[270px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={fr.storeForecasts} layout="vertical" margin={{ left: 8, right: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 10, fill: '#64748b' }} tickFormatter={(v) => `₹${(Number(v) / 1000).toFixed(0)}k`} />
                    <YAxis type="category" dataKey="storeId" width={58} tick={{ fontSize: 10, fill: '#334155' }} />
                    <ReferenceLine x={0} stroke="#0f172a" />
                    <Tooltip formatter={(v) => fmtInrExact(Number(v ?? 0))} />
                    <Bar dataKey="forecast8wCmAdj" name="8w Forecast CM (Adj)" radius={[0, 3, 3, 0]}>
                      {fr.storeForecasts.map((s) => (
                        <Cell key={s.storeId} fill={s.status === 'severe_loss' ? '#e11d48' : s.status === 'moderate_loss' ? '#f59e0b' : '#2563eb'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: INTERACTIVE BUSINESS SCENARIO SIMULATOR */}
      {subTab === 'simulator' && simResult && (
        <div className="space-y-6">
          {/* Preset Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div className="text-xs font-semibold text-slate-900">Quick Scenario Presets (Hypothetical 8-Week Simulations)</div>
              <button
                type="button"
                onClick={() => applyPreset('A')}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset to Baseline (A)
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {fr.scenarios.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => applyPreset(s.id)}
                  className="px-2.5 py-1.5 text-[11px] font-medium bg-slate-50 hover:bg-blue-50 hover:text-blue-700 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  {s.code}: {s.name.length > 28 ? `${s.name.slice(0, 26)}…` : s.name}
                </button>
              ))}
            </div>
          </div>

          {/* Sliders + Live P&L Output */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              {[
                { label: 'Order Volume Change (%)', val: orderChangePct, min: -30, max: 60, step: 1, fmt: `${orderChangePct >= 0 ? '+' : ''}${orderChangePct}%`, set: setOrderChangePct },
                { label: 'Rider Cost Change (%)', val: riderChangePct, min: -30, max: 20, step: 1, fmt: `${riderChangePct >= 0 ? '+' : ''}${riderChangePct}%`, set: setRiderChangePct },
                { label: 'AOV / MOV Basket Lift (%)', val: aovChangePct, min: -15, max: 40, step: 1, fmt: `${aovChangePct >= 0 ? '+' : ''}${aovChangePct}%`, set: setAovChangePct },
                { label: 'Base Delivery Fee (₹/order)', val: deliveryFee ?? 0, min: 0, max: 40, step: 1, fmt: `₹${(deliveryFee ?? 0).toFixed(2)}`, set: setDeliveryFee },
                { label: 'Free-Delivery User Share (%)', val: freeDeliverySharePct, min: 0, max: 100, step: 1, fmt: `${freeDeliverySharePct.toFixed(1)}%`, set: setFreeDeliverySharePct },
                { label: `Close Worst Stores (0–${Math.max(0, fr.baselineUnitParams.storesOrderedWorstFirst.length - 1)})`, val: closeWorstStores, min: 0, max: Math.max(0, fr.baselineUnitParams.storesOrderedWorstFirst.length - 1), step: 1, fmt: `${closeWorstStores} closed (${simResult.activeStores} open)`, set: setCloseWorstStores },
                { label: 'Discount Rate (% of GMV)', val: discountPct ?? 0, min: 0, max: 10, step: 0.1, fmt: `${(discountPct ?? 0).toFixed(2)}%`, set: setDiscountPct },
                { label: 'Refund Rate (% of GMV)', val: refundPct ?? 0, min: 0, max: 8, step: 0.1, fmt: `${(refundPct ?? 0).toFixed(2)}%`, set: setRefundPct },
                { label: 'Packaging Cost (₹/order)', val: pkgCost ?? 7, min: 0, max: 20, step: 0.5, fmt: `₹${(pkgCost ?? 7).toFixed(2)}`, set: setPkgCost },
              ].map((ctrl) => (
                <label key={ctrl.label} className="block space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <span className="font-medium text-slate-700">{ctrl.label}</span>
                    <span className="font-mono tabular-nums font-semibold text-blue-700">{ctrl.fmt}</span>
                  </div>
                  <input
                    type="range"
                    min={ctrl.min}
                    max={ctrl.max}
                    step={ctrl.step}
                    value={ctrl.val}
                    onChange={(e) => ctrl.set(Number(e.target.value))}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                </label>
              ))}
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">Simulated 8-Week P&amp;L</h3>
                  <StatusText status={simResult.profitable ? 'passed' : 'warning'} label={simResult.profitable ? 'PROFITABLE' : 'LOSS'} />
                </div>
                <div className={`mt-2 text-2xl font-bold font-mono tabular-nums ${simResult.profitable ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {fmtInrExact(simResult.cmAdj)}
                </div>
                <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                  Delta vs Baseline: {simResult.deltaVsBase >= 0 ? '+' : ''}{fmtInrExact(simResult.deltaVsBase)} · Literal: {fmtInrExact(simResult.cmLit)}
                </div>
              </div>
              <div className="border-t border-slate-100 pt-3 space-y-1.5 text-xs font-mono tabular-nums">
                {[
                  ['Active Stores / Store-Nights', `${simResult.activeStores} / ${fmtNumber(simResult.storeNights)}`],
                  ['Orders / Orders per SN', `${fmtNumber(simResult.orders)} (${simResult.ordersPerSn.toFixed(2)})`],
                  ['Effective Avg Delivery Fee', fmtInrExact(simResult.effectiveAvgFee)],
                  ['Net Revenue (Adj)', fmtInrExact(simResult.nrAdj)],
                  ['Rider + Packaging (Variable)', fmtInrExact(simResult.rider + simResult.pkg)],
                  ['Fixed Store-Night Overhead', fmtInrExact(simResult.fixedOvh)],
                  ['CM / Order (Adj)', fmtInrExact(simResult.cmPerOrdAdj)],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between">
                    <span className="font-sans text-slate-600">{k}</span>
                    <span className="font-semibold text-slate-900">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Scenario Comparison Bar Chart & Break-Even Curve */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900">Profitability Scenario Comparison (8 Weeks, ₹)</h3>
              <p className="text-xs text-slate-500 mb-3">
                Best: <span className="font-semibold text-emerald-700">{bestScen?.code} ({fmtInr(bestScen?.cmAdj ?? 0)})</span> · Worst: <span className="font-semibold text-rose-700">{worstScen?.code} ({fmtInr(worstScen?.cmAdj ?? 0)})</span>
              </p>
              <div className="h-[270px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={fr.scenarios}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} tickFormatter={(v) => `₹${(Number(v) / 100000).toFixed(1)}L`} />
                    <ReferenceLine y={0} stroke="#0f172a" />
                    <Tooltip
                      formatter={(v, _n, item) => [fmtInrExact(Number(v ?? 0)), item?.payload?.name ?? 'CM (Adj)']}
                    />
                    <Bar dataKey="cmAdj" name="CM (Adj)" radius={[3, 3, 0, 0]}>
                      {fr.scenarios.map((s) => (
                        <Cell key={s.id} fill={s.cmAdj >= 0 ? '#059669' : '#e11d48'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900">Break-Even Curve (CM vs Orders / Store-Night)</h3>
              <p className="text-xs text-slate-500 mb-3">Shows exact order density needed to cross ₹0 profitability across strategies.</p>
              <div className="h-[270px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={fr.breakEvenCurve}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="ordersPerStoreNight" tick={{ fontSize: 11, fill: '#475569' }} label={{ value: 'Orders / Store-Night', position: 'insideBottom', offset: -4, fontSize: 10 }} height={38} />
                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} tickFormatter={(v) => `₹${(Number(v) / 100000).toFixed(1)}L`} />
                    <ReferenceLine y={0} stroke="#0f172a" strokeDasharray="4 4" />
                    <Tooltip formatter={(v) => fmtInrExact(Number(v ?? 0))} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line type="monotone" dataKey="cmAdj8w" name="Current Fee (16 Stores)" stroke="#e11d48" strokeWidth={2} dot={{ r: 2.5 }} />
                    <Line type="monotone" dataKey="cmAdjWithFee8w" name="₹25 Fee (16 Stores)" stroke="#2563eb" strokeWidth={2.2} dot={{ r: 2.5 }} />
                    <Line type="monotone" dataKey="cmAdjTop8Stores8w" name="₹25 Fee (Top 8 Stores)" stroke="#059669" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Complete Scenarios A–J Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">All Scenarios (A–J) — Exact 8-Week P&amp;L Reconciliation</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Scenario</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Stores</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Orders</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Ord/SN</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Net Rev (Adj)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Var. Cost</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Fixed Ovh</th>
                    <th className="py-2.5 px-3 font-semibold text-right">CM (Adj)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">CM (Lit)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Delta vs A</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {fr.scenarios.map((s) => (
                    <tr key={s.id} className={`hover:bg-slate-50/70 ${s.id === bestScen?.id ? 'bg-emerald-50/40' : ''}`}>
                      <td className="py-2.5 px-3 font-sans">
                        <div className="font-semibold text-slate-900">{s.code}: {s.name}</div>
                        <div className="text-[10.5px] text-slate-500">{s.assumptionsNote}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right">{s.activeStores}</td>
                      <td className="py-2.5 px-3 text-right">{fmtNumber(s.orders)}</td>
                      <td className="py-2.5 px-3 text-right">{s.ordersPerStoreNight.toFixed(2)}</td>
                      <td className="py-2.5 px-3 text-right">{fmtInr(s.netRevenueAdj)}</td>
                      <td className="py-2.5 px-3 text-right">{fmtInr(s.riderCost + s.packagingCost)}</td>
                      <td className="py-2.5 px-3 text-right">{fmtInr(s.fixedOverhead)}</td>
                      <td className={`py-2.5 px-3 text-right font-bold ${s.cmAdj >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{fmtInr(s.cmAdj)}</td>
                      <td className={`py-2.5 px-3 text-right ${s.cmLiteral >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{fmtInr(s.cmLiteral)}</td>
                      <td className={`py-2.5 px-3 text-right font-semibold ${s.cmDeltaVsBaselineAdj >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {s.cmDeltaVsBaselineAdj >= 0 ? '+' : ''}{fmtInr(s.cmDeltaVsBaselineAdj)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: HISTORICAL 16-WEEK TRENDS */}
      {subTab === 'history' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900">16-Week History: Day vs Night Orders</h3>
              <p className="text-xs text-slate-500 mb-3">Pre-launch (W1–W8): 0 night orders. Post-launch (W9–W16): launched 28 Sep 2026.</p>
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={fr.historicalWeeks}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="weekLabel" tick={{ fontSize: 10, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="dayOrders" name="Day Orders" fill="#cbd5e1" />
                    <Bar dataKey="nightOrders" name="Night Orders" fill="#2563eb" />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900">Daily Night Orders (56 Days) + 7-Day MA</h3>
              <p className="text-xs text-slate-500 mb-3">Actual daily volume post-launch shows gentle decay then plateau.</p>
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={fr.dailyNightSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 9, fill: '#64748b' }} interval={6} tickFormatter={(v) => String(v).slice(5)} />
                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} domain={['auto', 'auto']} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="nightOrders" name="Daily Night Orders" fill="#93c5fd" />
                    <Line type="monotone" dataKey="ma7" name="7-Day Moving Avg" stroke="#0c162b" strokeWidth={2.2} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900">City-Wise Weekly Night Orders (Post-Launch)</h3>
              <div className="h-[250px] mt-3">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={fr.cityWeeklyTrends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="weekLabel" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    {citiesInSeries.map((c) => (
                      <Line key={c} type="monotone" dataKey={c} stroke={CITY_COLORS[c] ?? '#64748b'} strokeWidth={2.2} dot={{ r: 2.5 }} />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900">Weekly Repeat Rate (%) &amp; Refund Rate (%)</h3>
              <div className="h-[250px] mt-3">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={fr.historicalWeeks.filter((w) => w.phase === 'post_launch')}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="weekLabel" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `${v}%`} />
                    <Tooltip formatter={(v) => `${Number(v ?? 0).toFixed(2)}%`} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line type="monotone" dataKey="repeatRatePct" name="Weekly Repeat Rate %" stroke="#2563eb" strokeWidth={2.2} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="refundRatePct" name="Refund Rate %" stroke="#e11d48" strokeWidth={2.2} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Complete 16-Week Historical Performance Table</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3 font-semibold">Week</th>
                    <th className="py-2 px-3 font-semibold">Phase</th>
                    <th className="py-2 px-3 font-semibold text-right">Day Ord</th>
                    <th className="py-2 px-3 font-semibold text-right">Night Ord</th>
                    <th className="py-2 px-3 font-semibold text-right">GMV</th>
                    <th className="py-2 px-3 font-semibold text-right">AOV</th>
                    <th className="py-2 px-3 font-semibold text-right">Rider/Ord</th>
                    <th className="py-2 px-3 font-semibold text-right">Refund %</th>
                    <th className="py-2 px-3 font-semibold text-right">Repeat %</th>
                    <th className="py-2 px-3 font-semibold text-right">CM (Adj)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {fr.historicalWeeks.map((w) => (
                    <tr key={w.weekStart} className={w.phase === 'pre_launch' ? 'bg-slate-50/40 text-slate-500' : ''}>
                      <td className="py-2 px-3 font-sans font-medium text-slate-800">{w.weekLabel} ({w.weekStart.slice(5)})</td>
                      <td className="py-2 px-3 font-sans">{w.phase === 'pre_launch' ? 'Pre-launch' : 'Post-launch'}</td>
                      <td className="py-2 px-3 text-right">{fmtNumber(w.dayOrders)}</td>
                      <td className="py-2 px-3 text-right">{fmtNumber(w.nightOrders)}</td>
                      <td className="py-2 px-3 text-right">{w.nightOrders > 0 ? fmtInr(w.nightGmv) : '—'}</td>
                      <td className="py-2 px-3 text-right">{w.nightOrders > 0 ? fmtInrExact(w.nightAov) : '—'}</td>
                      <td className="py-2 px-3 text-right">{w.nightOrders > 0 ? fmtInrExact(w.avgRiderCostPerOrder) : '—'}</td>
                      <td className="py-2 px-3 text-right">{w.nightOrders > 0 ? fmtPct(w.refundRatePct) : '—'}</td>
                      <td className="py-2 px-3 text-right">{w.nightOrders > 0 ? fmtPct(w.repeatRatePct) : '—'}</td>
                      <td className={`py-2 px-3 text-right font-semibold ${w.nightCmAdj < 0 ? 'text-rose-700' : 'text-slate-400'}`}>
                        {w.nightOrders > 0 ? fmtInr(w.nightCmAdj) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: CITY & STORE PLAN */}
      {subTab === 'cities' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">City-Level Recommendations &amp; Break-Even Gap</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">City</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Stores</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Current Ord/SN</th>
                    <th className="py-2.5 px-3 font-semibold text-right">BE Ord/SN</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Gap / SN</th>
                    <th className="py-2.5 px-3 font-semibold text-right">8w Fcast Ord</th>
                    <th className="py-2.5 px-3 font-semibold text-right">8w Fcast CM (Adj)</th>
                    <th className="py-2.5 px-3 font-semibold">Recommended Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {fr.cityForecasts.map((c) => (
                    <tr key={c.city} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{c.city}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right">{c.nightEnabledStores}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right">{c.currentOrdersPerSn.toFixed(2)}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right">{c.breakEvenOrdersPerSnAdj?.toFixed(2) ?? '—'}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right font-semibold text-amber-700">
                        {c.additionalOrdersNeededPerSnAdj !== null ? `+${c.additionalOrdersNeededPerSnAdj.toFixed(2)}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right">{fmtNumber(c.forecast8wOrders)}</td>
                      <td className={`py-2.5 px-3 font-mono tabular-nums text-right font-bold ${c.forecast8wCmAdj >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {fmtInr(c.forecast8wCmAdj)}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{c.recommendedAction}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900">Store-Level Forecast Matrix ({filteredStores.length} Night-Enabled Stores)</h3>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={storeSearch}
                    onChange={(e) => setStoreSearch(e.target.value)}
                    placeholder="Filter store or city..."
                    className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg w-48"
                  />
                </div>
                <select
                  value={storeSort}
                  onChange={(e) => setStoreSort(e.target.value as 'worst' | 'best' | 'orders')}
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                >
                  <option value="worst">Worst CM First</option>
                  <option value="best">Best CM First</option>
                  <option value="orders">Most Orders First</option>
                </select>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3 font-semibold">Store</th>
                    <th className="py-2 px-3 font-semibold">City</th>
                    <th className="py-2 px-3 font-semibold text-right">Hist 8w Ord</th>
                    <th className="py-2 px-3 font-semibold text-right">Ord/Night</th>
                    <th className="py-2 px-3 font-semibold text-right">BE Ord/Night</th>
                    <th className="py-2 px-3 font-semibold text-right">F4w Ord</th>
                    <th className="py-2 px-3 font-semibold text-right">F8w Ord</th>
                    <th className="py-2 px-3 font-semibold text-right">F12w Ord</th>
                    <th className="py-2 px-3 font-semibold text-right">F8w CM (Adj)</th>
                    <th className="py-2 px-3 font-semibold">Tier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {filteredStores.map((s) => (
                    <tr key={s.storeId} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 font-semibold text-slate-900">{s.storeId}</td>
                      <td className="py-2 px-3 font-sans text-slate-700">{s.city}</td>
                      <td className="py-2 px-3 text-right">{fmtNumber(s.historical8wOrders)}</td>
                      <td className="py-2 px-3 text-right">{s.currentOrdersPerNight.toFixed(2)}</td>
                      <td className="py-2 px-3 text-right">{s.breakEvenOrdersPerNightAdj?.toFixed(2) ?? '—'}</td>
                      <td className="py-2 px-3 text-right">{fmtNumber(s.forecast4wOrders)}</td>
                      <td className="py-2 px-3 text-right">{fmtNumber(s.forecast8wOrders)}</td>
                      <td className="py-2 px-3 text-right">{fmtNumber(s.forecast12wOrders)}</td>
                      <td className={`py-2 px-3 text-right font-bold ${s.forecast8wCmAdj >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {fmtInr(s.forecast8wCmAdj)}
                      </td>
                      <td className="py-2 px-3 font-sans">
                        <StatusText
                          status={s.status === 'near_breakeven' ? 'passed' : 'warning'}
                          label={s.status === 'near_breakeven' ? 'Near BE' : s.status === 'moderate_loss' ? 'Moderate loss' : 'Severe loss'}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: VALIDATION & ACCURACY */}
      {subTab === 'validation' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Chronological Model Comparison (Zero Data Leakage)</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Model</th>
                    <th className="py-2.5 px-3 font-semibold">Freq</th>
                    <th className="py-2.5 px-3 font-semibold">Train Period</th>
                    <th className="py-2.5 px-3 font-semibold">Test Period</th>
                    <th className="py-2.5 px-3 font-semibold text-right">MAE</th>
                    <th className="py-2.5 px-3 font-semibold text-right">RMSE</th>
                    <th className="py-2.5 px-3 font-semibold text-right">MAPE</th>
                    <th className="py-2.5 px-3 font-semibold">Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {fr.modelComparison.map((m) => (
                    <tr key={m.modelId} className={m.isChampion ? 'bg-blue-50/40' : ''}>
                      <td className="py-2.5 px-3 font-medium text-slate-900">
                        <div>{m.modelName}</div>
                        <div className="text-[10.5px] font-normal text-slate-500">{m.note}</div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{m.granularity}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">{m.trainPeriod}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">{m.testPeriod}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right">{m.mae.toFixed(2)}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right">{m.rmse.toFixed(2)}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right font-semibold">{m.mapePct.toFixed(2)}%</td>
                      <td className="py-2.5 px-3"><StatusText status={m.isChampion ? 'passed' : 'warning'} label={m.isChampion ? 'Champion' : 'Benchmark'} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 className="text-sm font-semibold text-slate-900">Seasonality Audit (Day-of-Week Averages)</h3>
                <StatusText
                  status={fr.seasonalityAudit.reliableSeasonalityDetected ? 'passed' : 'warning'}
                  label={fr.seasonalityAudit.reliableSeasonalityDetected ? 'Seasonal' : 'Not seasonal'}
                />
              </div>
              <p className="text-xs text-slate-600 mb-3">{fr.seasonalityAudit.assessment}</p>
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={fr.seasonalityAudit.dowAverages}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="dow" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} domain={['auto', 'auto']} />
                    <Tooltip />
                    <Bar dataKey="avgOrders" name="Avg Daily Orders" fill="#64748b" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">Validation Checks &amp; Out-of-Sample Fit</h3>
              </div>
              <div className="divide-y divide-slate-100">
                {fr.validationChecks.map((v) => (
                  <div key={v.id} className="px-4 py-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">{v.id}: {v.check}</span>
                      <StatusText status={v.status === 'info' ? 'passed' : v.status} />
                    </div>
                    <div className="font-mono text-[11px] text-blue-700 mt-0.5">{v.result}</div>
                    <div className="text-slate-500 mt-0.5">{v.notes}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">Assumptions</h3>
              <ul className="list-disc pl-5 text-xs text-slate-600 space-y-1.5">
                {fr.assumptions.map((a, i) => <li key={i}>{a}</li>)}
              </ul>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">Limitations</h3>
              <ul className="list-disc pl-5 text-xs text-slate-600 space-y-1.5">
                {fr.limitations.map((l, i) => <li key={i}>{l}</li>)}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: PRESERVED ORDER EXPLORER & CORE EXPORTS */}
      {subTab === 'explorer' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Existing Platform Deliverables</h3>
            <div className="flex flex-wrap gap-3">
              <a href="/api/export/cleaned-csv" className={exportBtnClass}>
                <Download className="w-3.5 h-3.5" />
                Cleaned Orders (CSV)
              </a>
              <a href="/api/export/sql" className={exportBtnClass}>
                <Download className="w-3.5 h-3.5" />
                12 SQL Queries (.sql)
              </a>
              <a href={`/api/export/excel${qs}`} className={exportBtnClass}>
                <Download className="w-3.5 h-3.5" />
                KPI Summary (Excel .xlsx)
              </a>
              <button type="button" onClick={() => downloadCfoPdfReport(snapshot)} className={exportBtnClass}>
                <Download className="w-3.5 h-3.5" />
                CFO Report (PDF)
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Interactive Cleaned Order Explorer</h3>
                <p className="text-xs text-slate-500">
                  Server-paginated view ({explorer ? fmtNumber(explorer.total) : 0} matching post-launch delivered orders).
                </p>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search order ID, customer, store..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 w-64"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3 font-semibold">Order ID</th>
                    <th className="py-2 px-3 font-semibold">City</th>
                    <th className="py-2 px-3 font-semibold">Date (IST)</th>
                    <th className="py-2 px-3 font-semibold text-right">Hr</th>
                    <th className="py-2 px-3 font-semibold">Type</th>
                    <th className="py-2 px-3 font-semibold">Exp Arm</th>
                    <th className="py-2 px-3 font-semibold text-right">GMV</th>
                    <th className="py-2 px-3 font-semibold text-right">Refund</th>
                    <th className="py-2 px-3 font-semibold text-right">Net Rev</th>
                    <th className="py-2 px-3 font-semibold text-right">Rider</th>
                    <th className="py-2 px-3 font-semibold text-right">Var. CM</th>
                    <th className="py-2 px-3 font-semibold">UTC→IST</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {loadingExp ? (
                    <tr>
                      <td colSpan={12} className="py-8 text-center text-slate-500 font-sans">Loading page...</td>
                    </tr>
                  ) : !explorer || explorer.rows.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-8 text-center text-slate-500 font-sans">No matching orders found.</td>
                    </tr>
                  ) : (
                    explorer.rows.map((r) => (
                      <tr key={r.orderId} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3 font-medium text-slate-900">{r.orderId}</td>
                        <td className="py-2 px-3 font-sans text-slate-700">{r.city}</td>
                        <td className="py-2 px-3 text-slate-600">{r.orderDateIst}</td>
                        <td className="py-2 px-3 text-right">{String(r.hourIst).padStart(2, '0')}</td>
                        <td className="py-2 px-3 font-sans">{r.orderType}</td>
                        <td className="py-2 px-3 font-sans text-slate-600">{r.experimentGroup}</td>
                        <td className="py-2 px-3 text-right">{fmtInrExact(r.gmv)}</td>
                        <td className="py-2 px-3 text-right text-rose-700">{r.refundAmount > 0 ? fmtInrExact(r.refundAmount) : '—'}</td>
                        <td className="py-2 px-3 text-right">{fmtInrExact(r.netRevenue)}</td>
                        <td className="py-2 px-3 text-right">{fmtInrExact(r.riderCost)}</td>
                        <td className={`py-2 px-3 text-right font-semibold ${r.contributionMargin >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {fmtInrExact(r.contributionMargin)}
                        </td>
                        <td className="py-2 px-3 font-sans text-slate-500">{r.wasUtcConverted ? 'Yes' : 'No'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {explorer && explorer.total > 0 && (
              <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                <span>
                  Page {explorer.page} of {Math.max(1, Math.ceil(explorer.total / explorer.pageSize))}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Prev
                  </button>
                  <button
                    disabled={page >= Math.ceil(explorer.total / explorer.pageSize)}
                    onClick={() => setPage((p) => p + 1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
