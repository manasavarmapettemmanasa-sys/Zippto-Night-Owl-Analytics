import { AnalyticsSnapshotResponse } from '../../../shared/types';
import { SectionTitle, StatusText } from '../UiPrimitives';

export function ValidationView({ snapshot }: { snapshot: AnalyticsSnapshotResponse }) {
  return (
    <div className="space-y-6">
      <SectionTitle
        title="Testing & Validation Audit"
        subtitle="Compares expected analytical logic against live calculated outputs. Checks that cannot be verified are marked unresolved or pending — never faked as passed."
      />

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 font-semibold">ID</th>
                <th className="py-3 px-4 font-semibold">Validation Area</th>
                <th className="py-3 px-4 font-semibold">Expected Calculation Logic</th>
                <th className="py-3 px-4 font-semibold">Actual Calculated Result</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold">Audit Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {snapshot.validationChecks.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono font-semibold text-blue-700">{v.id}</td>
                  <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">{v.area}</td>
                  <td className="py-3 px-4 text-slate-600 max-w-xs">{v.expectedLogic}</td>
                  <td className="py-3 px-4 font-mono text-slate-800 max-w-xs">{v.actualResult}</td>
                  <td className="py-3 px-4">
                    <StatusText status={v.status} />
                  </td>
                  <td className="py-3 px-4 text-slate-500 max-w-xs">{v.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Limitations from README / Cost sheet */}
      {snapshot.datasetMeta.readmeExcerpt && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-2">Uploaded README.md Reference</h3>
          <pre className="text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-4 overflow-x-auto whitespace-pre-wrap max-h-[280px]">
            {snapshot.datasetMeta.readmeExcerpt}
          </pre>
        </div>
      )}

      {snapshot.datasetMeta.questionsExcerpt && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-2">Uploaded questions.md Reference</h3>
          <pre className="text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-4 overflow-x-auto whitespace-pre-wrap max-h-[280px]">
            {snapshot.datasetMeta.questionsExcerpt}
          </pre>
        </div>
      )}
    </div>
  );
}
