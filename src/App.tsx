import { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Sparkles,
  Database,
  Code2,
  Calculator,
  FlaskConical,
  BarChart3,
  FileText,
  Scale,
  TrendingUp,
  ShieldCheck,
  Home,
  Menu,
  X,
  UploadCloud,
} from 'lucide-react';
import { AnalyticsSnapshotResponse, DashboardFilters } from '../shared/types';
import { FilterBar } from './components/FilterBar';
import { LandingView } from './components/views/LandingView';
import { ExecutiveDashboardView } from './components/views/ExecutiveDashboardView';
import { CleaningQualityView } from './components/views/CleaningQualityView';
import { SqlQuestionsView } from './components/views/SqlQuestionsView';
import { UnitEconomicsView } from './components/views/UnitEconomicsView';
import { ExperimentView } from './components/views/ExperimentView';
import { BiStudioView } from './components/views/BiStudioView';
import { AskAiView } from './components/views/AskAiView';
import { CfoReportView } from './components/views/CfoReportView';
import { AiJudgementView } from './components/views/AiJudgementView';
import { ForecastExplorerView } from './components/views/ForecastExplorerView';
import { ValidationView } from './components/views/ValidationView';

type TabId =
  | 'home'
  | 'executive'
  | 'bi'
  | 'cleaning'
  | 'sql'
  | 'economics'
  | 'experiment'
  | 'ai'
  | 'cfo'
  | 'judgement'
  | 'forecast'
  | 'validation';

const NAV_ITEMS: { id: TabId; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Overview & Data', icon: Home },
  { id: 'executive', label: 'Executive Dashboard', icon: LayoutDashboard },
  { id: 'bi', label: 'Power BI Studio (6p)', icon: BarChart3 },
  { id: 'cleaning', label: 'Data Cleaning', icon: Database },
  { id: 'sql', label: '12 SQL Questions', icon: Code2 },
  { id: 'economics', label: 'Unit Economics', icon: Calculator },
  { id: 'experiment', label: 'Experiment Analysis', icon: FlaskConical },
  { id: 'ai', label: 'Ask Ziptto AI', icon: Sparkles },
  { id: 'cfo', label: 'CFO Report', icon: FileText },
  { id: 'judgement', label: 'AI Judgement', icon: Scale },
  { id: 'forecast', label: 'Forecast & Explorer', icon: TrendingUp },
  { id: 'validation', label: 'Validation Audit', icon: ShieldCheck },
];

const SHOW_FILTERS_TABS = new Set<TabId>(['executive', 'bi', 'economics', 'experiment', 'forecast']);

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [filters, setFilters] = useState<DashboardFilters>({});
  const [snapshot, setSnapshot] = useState<AnalyticsSnapshotResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const fetchSnapshot = useCallback(async (f: DashboardFilters) => {
    setLoading(true);
    setFetchError(null);
    try {
      const params = new URLSearchParams();
      if (f.city && f.city !== 'all') params.set('city', f.city);
      if (f.week && f.week !== 'all') params.set('week', f.week);
      if (f.orderType && f.orderType !== 'all') params.set('orderType', f.orderType);
      if (f.experimentGroup && f.experimentGroup !== 'all') params.set('experimentGroup', f.experimentGroup);
      if (f.dateFrom) params.set('dateFrom', f.dateFrom);
      if (f.dateTo) params.set('dateTo', f.dateTo);

      const res = await fetch(`/api/snapshot?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to load analytics snapshot from server.');
      const data = (await res.json()) as AnalyticsSnapshotResponse;
      setSnapshot(data);
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : 'Network error loading snapshot.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchSnapshot(filters);
  }, [filters, fetchSnapshot]);

  const handleUploaded = (snap: AnalyticsSnapshotResponse) => {
    setFilters({});
    setSnapshot(snap);
    setActiveTab('executive');
  };

  const handleResetDataset = async () => {
    try {
      const res = await fetch('/api/reset', { method: 'POST' });
      const data = (await res.json()) as AnalyticsSnapshotResponse;
      setFilters({});
      setSnapshot(data);
      setActiveTab('home');
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : 'Failed to reset dataset.');
    }
  };

  const goUpload = () => {
    setActiveTab('home');
    setMobileMenuOpen(false);
    setTimeout(() => {
      document.getElementById('dataset-upload')?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-navy-900 text-slate-200">
      <div className="h-16 px-5 flex items-center border-b border-navy-800 shrink-0">
        <button
          onClick={() => {
            setActiveTab('home');
            setMobileMenuOpen(false);
          }}
          className="text-left cursor-pointer"
        >
          <div className="text-sm font-extrabold tracking-tight text-white font-display whitespace-nowrap">
            ZIPTTO NIGHT OWL
          </div>
          <div className="text-[11px] text-indigo-300 font-medium whitespace-nowrap">
            Analytics Platform
          </div>
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:bg-navy-800 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-navy-800 shrink-0">
        <div className="text-[11px] text-slate-400">
          {snapshot?.status === 'ready'
            ? `Dataset: ${snapshot.datasetMeta.sourceLabel}`
            : 'Dataset: Awaiting upload'}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f6f8fc] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 sticky top-0 h-screen no-print">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[260px] h-full shadow-2xl">{renderSidebarContent()}</div>
          <div
            className="flex-1 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="fixed top-4 right-4 p-2 rounded-lg bg-white text-slate-900 shadow-md"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Single-Row Top Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-5 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm font-semibold text-slate-900 truncate whitespace-nowrap">
              {activeNav.label}
            </div>
          </div>

          <button
            onClick={goUpload}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-navy-900 hover:bg-navy-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            {snapshot?.status === 'ready' ? 'Manage Dataset' : 'Upload Dataset'}
          </button>
        </header>

        {/* Scrollable Viewport */}
        <main className="flex-1 px-5 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {fetchError && (
            <div className="mb-5 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-xs text-rose-800">
              {fetchError}
            </div>
          )}

          {!snapshot ? (
            <div className="py-24 text-center text-sm text-slate-500">
              Connecting to Ziptto analytics backend...
            </div>
          ) : (
            <>
              {SHOW_FILTERS_TABS.has(activeTab) && (
                <FilterBar
                  filters={filters}
                  availableCities={snapshot.datasetMeta.availableCities}
                  availableWeeks={snapshot.datasetMeta.availableWeeks}
                  minDate={snapshot.datasetMeta.minDate}
                  maxDate={snapshot.datasetMeta.maxDate}
                  disabled={snapshot.status !== 'ready'}
                  loading={loading}
                  onChange={setFilters}
                  onReset={() => setFilters({})}
                />
              )}

              {activeTab === 'home' && (
                <LandingView
                  snapshot={snapshot}
                  onUploaded={handleUploaded}
                  onReset={() => void handleResetDataset()}
                  onNavigate={(tab) => setActiveTab(tab as TabId)}
                />
              )}
              {activeTab === 'executive' && (
                <ExecutiveDashboardView snapshot={snapshot} onUploadClick={goUpload} />
              )}
              {activeTab === 'bi' && (
                <BiStudioView snapshot={snapshot} onUploadClick={goUpload} />
              )}
              {activeTab === 'cleaning' && (
                <CleaningQualityView snapshot={snapshot} onUploadClick={goUpload} />
              )}
              {activeTab === 'sql' && <SqlQuestionsView snapshot={snapshot} />}
              {activeTab === 'economics' && (
                <UnitEconomicsView snapshot={snapshot} onUploadClick={goUpload} />
              )}
              {activeTab === 'experiment' && (
                <ExperimentView snapshot={snapshot} onUploadClick={goUpload} />
              )}
              {activeTab === 'ai' && <AskAiView snapshot={snapshot} filters={filters} />}
              {activeTab === 'cfo' && (
                <CfoReportView snapshot={snapshot} onUploadClick={goUpload} />
              )}
              {activeTab === 'judgement' && <AiJudgementView />}
              {activeTab === 'forecast' && (
                <ForecastExplorerView
                  snapshot={snapshot}
                  filters={filters}
                  onUploadClick={goUpload}
                />
              )}
              {activeTab === 'validation' && <ValidationView snapshot={snapshot} />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
