import { SectionTitle } from '../UiPrimitives';

const JUDGEMENT_SECTIONS = [
  {
    title: '1. Where AI Helped in Data Analysis',
    points: [
      'Accelerated scaffolding of the streaming two-pass CSV parser capable of handling ~340,000 raw order rows without loading raw data into the browser.',
      'Generated clean MySQL 8 compatible CTE patterns (DENSE_RANK, ROW_NUMBER deduplication, CROSS JOIN calendar matrices) for all 12 business questions.',
      'Drafted exact statistical helper routines (Welch two-sample t-test, two-proportion z-test, chi-square balance check) and responsive Recharts visual components.',
      'Powered natural-language executive Q&A inside Ask Ziptto AI grounded solely in computed backend metrics.',
    ],
  },
  {
    title: '2. Where AI Generated Suggestions (Evaluated Critically)',
    points: [
      'Column-name matching heuristics across potential schema variants (e.g., order_timestamp vs placed_at, delivery_fee vs shipping_fee).',
      'Fuzzy city spelling normalization candidates (edit-distance matching plus whitespace/casing cleanup).',
      'Draft structure for the 90-day CFO action plan and risk mitigations — always parameterized by actual calculated numbers rather than static copy.',
    ],
  },
  {
    title: '3. Common AI Pitfalls & Mistakes Caught During Verification',
    points: [
      'Silent fabrication risk: naive analytics prototypes often insert placeholder/mock KPIs when files are missing. This build enforces zero mock data and displays explicit pending states instead.',
      'Zero-order store-night omission: a common SQL error is INNER JOINing stores to orders, which silently drops store-nights with zero orders and understates Night cash burn. We enforced a full CROSS JOIN of night-enabled stores × calendar dates.',
      'Naive timestamp assumption: blindly treating all timestamps as UTC or all as IST shifts 00:00–04:00 IST orders out of the Night window. Pass 1 now profiles explicit offsets and empirical hourly peaks per source_system.',
      'Refund double-counting / deletion: dropping negative GMV rows inflates Net GMV, while treating them as full orders double-counts rider and packaging costs. Refund rows are preserved separately and linked by original order_id.',
      'Pseudoreplication in A/B testing: treating individual orders as independent samples exaggerates statistical significance. All experiment tests aggregate strictly to assigned customers (LEFT JOIN from experiment_assignment).',
    ],
  },
  {
    title: '4. How Calculations Were Verified',
    points: [
      'Row reconciliation check: Raw rows = Duplicates removed + Test orders removed + Refund rows retained + Non-delivered excluded + Cleaned delivered orders.',
      'Cost allocation audit: Night store-night fixed overhead is never applied to Day orders and is attributed directly to each store’s canonical city.',
      'Scope enforcement: Q1 spans all 16 weeks; Q2–Q9 and Q12 filter strictly to 28 September 2026 00:00 IST onwards; Q10 and Q11 inspect raw orders.csv.',
      'Statistical rigor: Welch t-test degrees of freedom, 95% confidence intervals, Sample Ratio Mismatch chi-square, and weekly novelty-effect decomposition are computed dynamically.',
    ],
  },
  {
    title: '5. How Human Validation Improved the Analysis',
    points: [
      'Requiring explicit documentation of data limitations (missing SLA columns, orphaned refunds, short 8-week LTV horizon) prevents overclaiming causality to the CFO.',
      'Inspecting the raw README.md, questions.md, and source_system distributions before finalizing business rules ensures domain fidelity over generic assumptions.',
      'Keeping the final CFO verdict anchored strictly in calculated unit economics and experiment CM/user — separating volume lift from actual profitability.',
    ],
  },
];

export function AiJudgementView() {
  return (
    <div className="space-y-6">
      <SectionTitle
        title="AI Judgement & Verification Report"
        subtitle="Transparent engineering and analytical audit detailing where AI assisted, what assumptions were challenged, and how human validation protected correctness."
      />

      <div className="space-y-4">
        {JUDGEMENT_SECTIONS.map((sec) => (
          <div key={sec.title} className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="text-base font-bold text-slate-900">{sec.title}</h3>
            <ul className="mt-3 space-y-2">
              {sec.points.map((pt, i) => (
                <li key={i} className="flex items-start gap-2.5 text-sm text-slate-700 leading-relaxed">
                  <span className="font-mono text-xs font-semibold text-blue-600 mt-1 shrink-0">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
