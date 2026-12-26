# Ziptto Night Owl Analytics

**Are Late-Night Orders Making or Losing Money?**

Full-stack analytics platform, streaming data-cleaning pipeline, MySQL 8 SQL analysis, unit economics model, A/B experimentation engine, demand forecasting, Power BI data-model exporter, and Gemini-powered decision assistant for Ziptto's midnight-to-4 AM delivery launch.

## Features & Modules

1. **Overview & Data** — Dataset Manager, chunked ZIP upload with atomic swap & rollback, nested ZIP support, and 9-file inventory audit.
2. **Executive Dashboard** — Headline KPIs, dynamic filters (city, week, date range, night/day, experiment arm), hourly & city economics.
3. **Power BI Studio (6 Pages)** — Interactive 6-page BI preview, 10-table star schema & ER diagram, 20 validated DAX measures, data dictionary, reconciliation checklist, and export downloads (`.zip`, `.xlsx`, `.pdf`, `.txt`).
4. **Data Cleaning & Quality** — Deduplication, UTC-to-IST timezone conversion, city spelling standardization, refund linkage (`-R`), and row-count reconciliation.
5. **12 SQL Business Questions** — Executable MySQL 8 queries with calculated results, charts, and CSV/JSON/Markdown/SQL exports.
6. **Unit Economics** — Hourly rider costs, packaging costs, refund-adjusted vs literal contribution margin, and zero-order store-night fixed overhead.
7. **Experiment Analysis** — Customer-level A/B evaluation (`free_delivery` vs `control`), Welch's t-test, two-proportion z-test, chi-square balance checks, confidence intervals, and weekly novelty decay.
8. **Ask Ziptto AI** — Server-side Gemini assistant grounded strictly in calculated dataset metrics.
9. **CFO Report** — Executive decision brief with downloadable PDF export.
10. **AI Judgement** — Transparency audit of AI assistance, corrections, and human verification.
11. **Forecast & Explorer** — 8-week demand projection, scenario comparisons, paginated order explorer, and exports.
12. **Validation Audit** — Independent Python/SQL-style reconciliation checks across every analytical module.

## Integrity Principle

This application contains **zero mock, sample, or hardcoded business data**. Every KPI, chart, SQL answer, statistical test, forecast, and export is computed dynamically on the Node.js backend from the uploaded original 9-file raw dataset.

## Original Raw Dataset

Download the original 9-file raw dataset archive (`1797833337810-zippto_night_owl_v1.1.zip`):

- **Source URL:** `https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797833337810-zippto_night_owl_v1.1.zip`

Required 9 raw files inside the archive:
1. `orders.csv` (~340,249 raw rows)
2. `customers.csv`
3. `stores.csv`
4. `riders.csv`
5. `experiment_assignment.csv`
6. `cost_sheet.json`
7. `cost_rider_by_hour.csv`
8. `questions.md`
9. `README.md`

> **Important:** Upload the **original 9-file raw dataset ZIP**, not the exported `Ziptto_PowerBI_Data_Package.zip` (`FactOrders.csv` / `Dim*.csv`). Uploads are extracted to a temporary staging directory, validated, ingested, and atomically swapped so any failed upload preserves your existing dataset intact.

## Setup & Running Locally

### Prerequisites
- Node.js 20+ and npm (or Bun)

### Installation
```bash
npm install
npm ls vite esbuild
```

### Environment Variables
Copy `.env.example` to `.env` and fill in values locally (never commit `.env` or API keys):

```env
GEMINI_API_KEY="your-gemini-api-key"
APP_URL="http://localhost:3000"
# Optional: HTTPS URL to fetch the original 9-file raw ZIP via the server recovery endpoint
ORIGINAL_DATASET_URL=""
```

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Optional (needed for Ask Ziptto AI) | Server-side `@google/genai` API key |
| `APP_URL` | Optional | Public app URL for self-referential links |
| `ORIGINAL_DATASET_URL` | Optional | HTTPS URL for server-side dataset download recovery |

### Run & Verify
```bash
npm run dev      # Starts Express + Vite on http://localhost:3000
npm run lint     # Runs TypeScript type checking (tsc --noEmit)
npm run build    # Builds production frontend bundle into dist/
```

## Power BI Export & Desktop Build

From **Power BI Studio (6p)** you can export:
- `Ziptto_PowerBI_Data_Package.zip` — All 10 star-schema CSVs (`FactOrders.csv`, `FactRefunds.csv`, `FactExperiment.csv`, `FactProfitability.csv`, `FactForecast.csv`, `DimDate.csv`, `DimCustomer.csv`, `DimStore.csv`, `DimCity.csv`, `DimRider.csv`), 10 summary CSVs, DAX library, data dictionary, Mermaid ER diagram, layout specs, and build guide.
- `Ziptto_Data_Model.xlsx` — 22-sheet Excel data model & reconciliation workbook.
- `Ziptto_Implementation_Guide.pdf` — 4-page build guide.
- `Ziptto_DAX_Measures.txt` — All 20 validated DAX measures.

> **Note on `.pbix` files:** Genuine binary `.pbix` compilation requires **Microsoft Power BI Desktop on Windows** (`msmdsrv.exe` Analysis Services VertiPaq engine). This server never fakes a `.pbix` by renaming a ZIP, CSV, or XLSX.

To assemble `Ziptto_Night_Owl_Analytics.pbix` on Windows:
1. Extract `Ziptto_PowerBI_Data_Package.zip` to a local folder.
2. Open **Power BI Desktop** → **Home → Get Data → Text/CSV** and import all 10 CSV files from `star_schema/`.
3. Verify column data types against `ziptto_data_dictionary.csv` and mark `DimDate[date_key]` as the Date Table.
4. Configure all 14 relationships in **Model View** (11 active, **R12** `FactExperiment ↔ DimCustomer` `1:1` set to **Both**, keep **R07**, **R08**, **R13** inactive).
5. Create a blank `_Measures` table and add all 20 measures from `Ziptto_DAX_Measures.txt` (preserving `CROSSFILTER` clauses on `Net GMV`, `Net Revenue`, and `Refund Rate`).
6. Build all 6 pages using `ziptto_dashboard_specs.md` / `Ziptto_Implementation_Guide.pdf`, reconcile against `summary_tables/`, and **File → Save As → `Ziptto_Night_Owl_Analytics.pbix`**.

## Analytical Methodology

- **Night Order Window:** `00:00:00` – `03:59:59 IST` after UTC-to-IST (`+05:30`) conversion per `source_system`.
- **Post-Launch Window:** `28 September 2026, 00:00 IST` onwards.
- **Deduplication & Scope:** All statuses deduplicated by exact `order_id`; unique test orders (`is_test = True`) and non-delivered (`CANCELLED`) orders excluded; unique refund rows (`-R` suffix) linked to original orders without double-counting GMV, rider cost, or packaging cost.
- **Geography:** Spelling/whitespace aliases standardized while keeping Gurugram distinct from Delhi NCR.
- **Contribution Margin (Refund-Adjusted):** `Gross Margin % × (Gross GMV − Discount − Refund GMV) + Delivery Fee − Rider Cost (by IST hour) − Packaging Cost − Fixed Night Store-Night Overhead`.
- **Fixed Store-Night Overhead:** Counts every night-enabled store × calendar night since launch, including **zero-order store-nights**, attributed strictly to Night orders.
- **A/B Experiment:** Evaluated at the assigned `customer_id` grain using Welch's two-sample t-test, two-proportion z-test, chi-square balance checks, 95% confidence intervals, and weekly novelty-decay tracking.

## Project Structure

- `shared/types.ts` — Shared TypeScript contracts.
- `server.ts` — Express server, chunked upload, safe nested-ZIP extraction, atomic swap/rollback, exports, and Vite middleware.
- `server/columnMap.ts` — Dynamic schema mapping, city normalization, and UTC/IST parsing.
- `server/pipeline.ts` — Two-pass streaming CSV ingestion and cleaning pipeline.
- `server/stats.ts`, `server/unitEconomics.ts`, `server/experiment.ts`, `server/forecasting.ts`, `server/independentAudit.ts` — Statistical and financial analytics modules.
- `server/powerbi.ts` — Star-schema CSV writer, DAX library, data dictionary, ER diagram, and 6-page layout specs.
- `server/ai.ts` — Server-side Gemini API integration.
- `src/` — React 19 + TypeScript + Tailwind CSS v4 + Recharts interface.

## Publishing to GitHub

1. Confirm `.env` and `data/raw/*` / `*.zip` are ignored by `.gitignore` (never commit API keys or raw archives).
2. Run `npm install`, `npm run lint`, and `npm run build` to verify locally.
3. Initialize/commit and push to your own GitHub repository.
