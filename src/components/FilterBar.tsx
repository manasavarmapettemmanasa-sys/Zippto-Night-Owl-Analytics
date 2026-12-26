import { Filter, RotateCcw } from 'lucide-react';
import { DashboardFilters, ExperimentGroupFilter, OrderType } from '../../shared/types';

interface FilterBarProps {
  filters: DashboardFilters;
  availableCities: string[];
  availableWeeks: string[];
  minDate: string | null;
  maxDate: string | null;
  disabled?: boolean;
  loading?: boolean;
  onChange: (next: DashboardFilters) => void;
  onReset: () => void;
}

export function FilterBar({
  filters,
  availableCities,
  availableWeeks,
  minDate,
  maxDate,
  disabled,
  loading,
  onChange,
  onReset,
}: FilterBarProps) {
  const hasActive =
    (filters.city && filters.city !== 'all') ||
    (filters.week && filters.week !== 'all') ||
    (filters.orderType && filters.orderType !== 'all') ||
    (filters.experimentGroup && filters.experimentGroup !== 'all') ||
    Boolean(filters.dateFrom) ||
    Boolean(filters.dateTo);

  return (
    <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 mb-6 flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 pr-2 border-r border-slate-200">
        <Filter className="w-3.5 h-3.5 text-blue-600" />
        <span>Filters</span>
      </div>

      <label className="flex items-center gap-1.5 text-xs text-slate-500">
        <span>City</span>
        <select
          disabled={disabled}
          value={filters.city ?? 'all'}
          onChange={(e) => onChange({ ...filters, city: e.target.value })}
          className="text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-50"
        >
          <option value="all">All Cities</option>
          {availableCities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>

      <label className="flex items-center gap-1.5 text-xs text-slate-500">
        <span>Week</span>
        <select
          disabled={disabled}
          value={filters.week ?? 'all'}
          onChange={(e) => onChange({ ...filters, week: e.target.value })}
          className="text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-50"
        >
          <option value="all">All Weeks</option>
          {availableWeeks.map((w, i) => (
            <option key={w} value={w}>
              W{i + 1} · {w}
            </option>
          ))}
        </select>
      </label>

      <label className="flex items-center gap-1.5 text-xs text-slate-500">
        <span>Order Type</span>
        <select
          disabled={disabled}
          value={filters.orderType ?? 'all'}
          onChange={(e) => onChange({ ...filters, orderType: e.target.value as OrderType })}
          className="text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-50"
        >
          <option value="all">Night + Day</option>
          <option value="night">Night (00:00–04:00 IST)</option>
          <option value="day">Day (04:00–24:00 IST)</option>
        </select>
      </label>

      <label className="flex items-center gap-1.5 text-xs text-slate-500">
        <span>Experiment</span>
        <select
          disabled={disabled}
          value={filters.experimentGroup ?? 'all'}
          onChange={(e) =>
            onChange({ ...filters, experimentGroup: e.target.value as ExperimentGroupFilter })
          }
          className="text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-50"
        >
          <option value="all">All Groups</option>
          <option value="treatment">Free Delivery</option>
          <option value="control">Control</option>
          <option value="unassigned">Unassigned</option>
        </select>
      </label>

      <label className="flex items-center gap-1.5 text-xs text-slate-500">
        <span>From</span>
        <input
          type="date"
          disabled={disabled}
          min={minDate ?? undefined}
          max={maxDate ?? undefined}
          value={filters.dateFrom ?? ''}
          onChange={(e) => onChange({ ...filters, dateFrom: e.target.value || undefined })}
          className="text-xs font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-50"
        />
      </label>

      <label className="flex items-center gap-1.5 text-xs text-slate-500">
        <span>To</span>
        <input
          type="date"
          disabled={disabled}
          min={minDate ?? undefined}
          max={maxDate ?? undefined}
          value={filters.dateTo ?? ''}
          onChange={(e) => onChange({ ...filters, dateTo: e.target.value || undefined })}
          className="text-xs font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-50"
        />
      </label>

      <div className="ml-auto flex items-center gap-3">
        {loading && <span className="text-xs text-blue-600 font-medium">Updating...</span>}
        {hasActive && (
          <button
            onClick={onReset}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 px-2.5 py-1.5 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        )}
      </div>
    </div>
  );
}
