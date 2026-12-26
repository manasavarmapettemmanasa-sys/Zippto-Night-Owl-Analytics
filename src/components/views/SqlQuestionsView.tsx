import { useState } from 'react';
import { Check, Copy, Download, FileCode, FileSpreadsheet, FileText, Wrench } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  ReferenceLine,
} from 'recharts';
import { AnalyticsSnapshotResponse, SqlQuestionResult } from '../../../shared/types';
import { downloadSqlValidationPdfReport } from '../../utils/pdfReport';
import { SectionTitle, StatusText } from '../UiPrimitives';

const PIE_COLORS = ['#6366f1', '#2563eb', '#0f172a', '#7c3aed'];

function downloadBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function tableToCsv(columns: string[], rows: Record<string, string | number | null>[]): string {
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [
    columns.map(esc).join(','),
    ...rows.map((r) => columns.map((c) => esc(r[c])).join(',')),
  ].join('\n');
}

function statusMeta(q: SqlQuestionResult): { status: 'passed' | 'warning' | 'unresolved' | 'pending'; label: string } {
  if (!q.available || q.validationStatus === 'pending') return { status: 'pending', label: 'Awaiting Data' };
  if (q.validationStatus === 'unresolved') return { status: 'unresolved', label: 'Unresolved' };
  if (q.validationStatus === 'fixed') return { status: 'passed', label: 'Fixed & Verified' };
  return { status: 'passed', label: 'Verified' };
}

function SqlChart({ q }: { q: SqlQuestionResult }) {
  if (!q.available || q.chartType === 'none' || !q.chartKeys || q.rows.length === 0) return null;
  const { x, y, label } = q.chartKeys;

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 h-[230px]">
      <ResponsiveContainer width="100%" height="100%">
        {q.chartType === 'line' ? (
          <LineChart data={q.rows}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis dataKey={x} tick={{ fontSize: 10, fill: '#64748b' }} />
            <YAxis tick={{ fontSize: 10, fill: '#64748b' }} />
            <Tooltip />
            <Line type="monotone" dataKey={y} name={label} stroke="#2563eb" strokeWidth={2} dot={{ r: 3 }} />
          </LineChart>
        ) : q.chartType === 'pie' ? (
          <PieChart>
            <Pie data={q.rows} dataKey={y} nameKey={x} outerRadius={76} label>
              {q.rows.map((_r, idx) => (
                <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip />
          </PieChart>
        ) : q.chartType === 'horizontalBar' ? (
          <BarChart data={q.rows} layout="vertical" margin={{ left: 32 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
            <XAxis type="number" tick={{ fontSize: 10, fill: '#64748b' }} />
            <YAxis type="category" dataKey={x} width={110} tick={{ fontSize: 10, fill: '#334155' }} />
            <ReferenceLine x={0} stroke="#64748b" />
            <Tooltip />
            <Bar dataKey={y} name={label} fill="#4f46e5" radius={[0, 4, 4, 0]} />
          </BarChart>
        ) : (
          <BarChart data={q.rows}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis dataKey={x} tick={{ fontSize: 10, fill: '#334155' }} />
            <YAxis tick={{ fontSize: 10, fill: '#64748b' }} />
            <ReferenceLine y={0} stroke="#64748b" />
            <Tooltip />
            <Bar dataKey={y} name={label} fill="#2563eb" radius={[4, 4, 0, 0]} />
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

export function SqlQuestionsView({ snapshot }: { snapshot: AnalyticsSnapshotResponse }) {
  const [selectedNum, setSelectedNum] = useState<number>(1);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const selected =
    snapshot.sqlQuestions.find((q) => q.number === selectedNum) ?? snapshot.sqlQuestions[0];

  const isReady = snapshot.status === 'ready';
  const fixedCnt = snapshot.sqlQuestions.filter((q) => q.validationStatus === 'fixed').length;
  const verifiedCnt = snapshot.sqlQuestions.filter((q) => q.validationStatus === 'verified').length;
  const unresolvedCnt = snapshot.sqlQuestions.filter((q) => q.validationStatus === 'unresolved').length;

  const handleCopy = (id: string, sql: string) => {
    void navigator.clipboard.writeText(sql);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="space-y-6">
      <SectionTitle
        title="SQL Analysis & Validation — All 12 Questions (MySQL 8)"
        subtitle="Dynamically executed against cleaned_orders (316,981 rows) and raw orders (340,249 rows, incl. -R refund ledger). Cross-checked independently with Python 3.11."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {isReady && (
              <button
                type="button"
                onClick={() => downloadSqlValidationPdfReport(snapshot)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                PDF Report
              </button>
            )}
            <a
              href="/api/export/sql"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileCode className="w-3.5 h-3.5" />
              All SQL (.sql)
            </a>
            {isReady && (
              <>
                <a
                  href="/api/export/sql-report-md"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Report (.md)
                </a>
                <a
                  href="/api/export/sql-results-csv"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Results (.csv)
                </a>
                <a
                  href="/api/export/sql-results-json"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  <FileCode className="w-3.5 h-3.5" />
                  JSON
                </a>
              </>
            )}
          </div>
        }
      />

      {/* Validation Scorecard Strip */}
      {isReady && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-xs">
            <div>
              <span className="text-slate-500">Total Questions:</span>{' '}
              <span className="font-mono font-semibold text-slate-900">{snapshot.sqlQuestions.length}</span>
            </div>
            <div>
              <span className="text-slate-500">Fixed &amp; Verified:</span>{' '}
              <span className="font-mono font-semibold text-blue-700">{fixedCnt}</span>
            </div>
            <div>
              <span className="text-slate-500">Verified:</span>{' '}
              <span className="font-mono font-semibold text-emerald-700">{verifiedCnt}</span>
            </div>
            <div>
              <span className="text-slate-500">Unresolved:</span>{' '}
              <span className={`font-mono font-semibold ${unresolvedCnt === 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
                {unresolvedCnt}
              </span>
            </div>
          </div>
          <StatusText
            status={unresolvedCnt === 0 ? 'passed' : 'warning'}
            label={unresolvedCnt === 0 ? 'All 12 Cross-Checked with Python 3.11' : `${unresolvedCnt} Unresolved`}
          />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left List Selector */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
          {snapshot.sqlQuestions.map((q) => {
            const active = q.number === selected?.number;
            const st = statusMeta(q);
            return (
              <button
                key={q.id}
                onClick={() => setSelectedNum(q.number)}
                className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                  active ? 'bg-blue-50 text-slate-900' : 'hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-semibold text-blue-700">{q.id}</span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 truncate max-w-[180px]">
                    {q.available ? q.answerHeadline : 'Pending'}
                  </span>
                </div>
                <div className="mt-1 text-xs font-medium text-slate-900 line-clamp-2 leading-snug">
                  {q.question}
                </div>
                <div className="mt-1">
                  <StatusText status={st.status} label={st.label} />
                </div>
              </button>
            );
          })}
        </div>

        {/* Right Detail Panel */}
        {selected && (
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-xs text-slate-500">
                  <span className="font-mono font-semibold text-blue-700">{selected.id}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{selected.scope}</span>
                </div>
                <h3 className="mt-1 text-lg font-bold text-slate-900">{selected.question}</h3>
              </div>
              <StatusText status={statusMeta(selected).status} label={statusMeta(selected).label} />
            </div>

            {/* Answer Callout */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
              <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">Calculated Answer</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
                {selected.answerHeadline}
              </div>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{selected.answerDetail}</p>
              {selected.pythonCrossCheck && (
                <div className="mt-2.5 pt-2.5 border-t border-slate-200 text-xs font-mono text-emerald-700">
                  {selected.pythonCrossCheck}
                </div>
              )}
            </div>

            {/* Bug Found & Fixed Note */}
            {selected.bugFoundAndFixed && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3.5 flex items-start gap-2.5">
                <Wrench className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-900 leading-relaxed">
                  <span className="font-semibold">Query Issue Found &amp; Fixed:</span> {selected.bugFoundAndFixed}
                </div>
              </div>
            )}

            {/* Beginner-Friendly Explanation & Business Insight */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                <div className="text-xs font-semibold text-slate-900 mb-1">Beginner-Friendly Explanation</div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {selected.beginnerExplanation ?? selected.explanation}
                </p>
              </div>
              <div className="bg-blue-50/50 border border-blue-200 rounded-lg p-4">
                <div className="text-xs font-semibold text-blue-900 mb-1">Business Insight</div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {selected.businessInsight ?? selected.explanation}
                </p>
              </div>
            </div>

            {/* Date / IST / Refund Validation Notes */}
            {selected.validationNotes && (
              <div className="text-xs text-slate-600 bg-white border border-slate-200 rounded-lg px-4 py-2.5">
                <span className="font-semibold text-slate-800">Scope &amp; Validation Check: </span>
                {selected.validationNotes}
              </div>
            )}

            {/* SQL Query */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <div className="text-xs font-semibold text-slate-700">MySQL 8 Compatible Query</div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      downloadBlob(
                        `ziptto_${selected.id.toLowerCase()}.sql`,
                        `-- ${selected.id}: ${selected.question}\n-- Answer: ${selected.answerHeadline}\n\n${selected.sql}\n`,
                        'application/sql;charset=utf-8'
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download {selected.id}.sql
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(selected.id, selected.sql)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    {copiedId === selected.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy SQL
                      </>
                    )}
                  </button>
                </div>
              </div>
              <pre className="bg-navy-950 text-slate-100 rounded-lg p-4 text-xs font-mono overflow-x-auto leading-relaxed">
                <code>{selected.sql}</code>
              </pre>
            </div>

            {/* Visualization */}
            <SqlChart q={selected} />

            {/* Result Table */}
            {selected.rows.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="text-xs font-semibold text-slate-700">
                    Actual Result Table ({selected.rows.length} rows)
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      downloadBlob(
                        `ziptto_${selected.id.toLowerCase()}_results.csv`,
                        tableToCsv(selected.columns, selected.rows),
                        'text/csv;charset=utf-8'
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Export Table CSV
                  </button>
                </div>
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        {selected.columns.map((c) => (
                          <th key={c} className="py-2 px-3 font-mono font-semibold whitespace-nowrap">
                            {c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selected.rows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/70">
                          {selected.columns.map((c) => {
                            const val = row[c];
                            const isNum = typeof val === 'number';
                            return (
                              <td
                                key={c}
                                className={`py-2 px-3 font-mono tabular-nums whitespace-nowrap ${
                                  isNum ? 'text-right text-slate-900' : 'text-slate-700'
                                }`}
                              >
                                {val === null || val === undefined
                                  ? '—'
                                  : isNum
                                  ? val.toLocaleString('en-IN', { maximumFractionDigits: 4 })
                                  : val}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
