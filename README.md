# TOKI Open-Sale Housing Intelligence Dashboard

A static data intelligence dashboard for evaluating TOKI open-sale housing units using structured TOKI PDF data, sanitized market references, rent estimates, payment alternatives, and project-level ranking metrics.

![Next.js](https://img.shields.io/badge/Next.js-14-black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)
![Leaflet](https://img.shields.io/badge/Leaflet-Map-green)
![Runtime](https://img.shields.io/badge/Runtime-Static_JSON-lightgrey)

---

## Overview

TOKI Open-Sale Housing Intelligence Dashboard is a static Next.js 14 application that helps users compare TOKI open-sale housing units against normalized market and rent reference data.

The application converts structured TOKI PDF records and sanitized provider-neutral market inputs into generated JSON datasets. The frontend reads those JSON files directly from `public/data/app/` and does not run a backend, database, scraper, crawler, browser automation, proxy, service key, or external API at runtime.

The result is a deployable, reproducible, and auditable dashboard for public-interest housing analysis.

---

## Problem

TOKI open-sale housing projects are commonly published as PDF lists. These PDFs contain valuable unit-level information such as sale price, square meters, floor, block, room type, and payment alternatives.

However, the raw PDF format makes it difficult to answer practical questions:

- Which units are priced below comparable market references?
- How do units rank within the same project?
- How does the m2 price compare across blocks, floors, and room types?
- What are the payment alternatives for a specific unit?
- What is the estimated rent and amortization profile when rent data exists?
- Which projects or cities offer the strongest relative pricing signals?

---

## Solution

This project transforms TOKI PDF-derived records into a static analytical dataset and renders it through a searchable dashboard.

The dashboard combines:

- TOKI unit sale prices,
- TOKI m2 prices,
- district-level market references,
- floor-aware market references,
- rent references,
- estimated rent,
- amortization,
- payment alternatives,
- project-level and unit-level ranking metrics.

When floor-level market data exists, the dashboard uses it. When it does not, it falls back to district-level estimates. Missing data is represented explicitly instead of being hidden.

---

## Key Features

- Searchable opportunity table with filters for location, room type, floor, block, price, m2, and market availability.
- Project and city map powered by Leaflet and React Leaflet.
- Unit detail panel with TOKI sale price, m2 price, market comparison, rent estimate, amortization, and payment options.
- Project-level analysis by room type, floor, block, and payment alternative.
- Selected-unit analysis with project rank, m2 rank, advantage rank, similar units, same-floor units, and same-block units.
- Sale price comparison using market m2 references.
- Rent reference comparison with estimated rent and amortization where available.
- Floor-aware market model with district-level fallback.
- Payment escalation scenarios using configurable annual increase assumptions.
- Static JSON runtime suitable for simple hosting and reproducible audits.

---

## Use Cases

- Compare TOKI open-sale units within the same project.
- Identify units priced below market reference estimates.
- Review payment alternatives at unit level.
- Compare floor, room type, and block-level pricing patterns.
- Model estimated installment growth under different annual increase assumptions.
- Inspect city and project distribution on a map.
- Build a reproducible public-interest dataset from sanitized housing inputs.
- Review generated market/rent assumptions without running a live backend.

---

## Architecture

```text
Sanitized pipeline inputs
        |
        v
Python data build script
        |
        v
Generated static JSON files
        |
        v
Next.js static dashboard
        |
        v
Search, map, project analysis, unit analysis
```

Runtime characteristics:

- No backend server logic is required for data access.
- No database is required.
- No external API is called by the frontend.
- No scraper, crawler, proxy, browser automation, or service key is used at runtime.
- The deployed application reads generated files from `public/data/app/`.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 14 App Router |
| Language | TypeScript |
| Map | Leaflet, React Leaflet |
| Icons | lucide-react |
| Data build | Python |
| Runtime data | Static JSON |

---

## Runtime Data Model

The frontend reads generated static files from `public/data/app/`.

| File | Purpose |
| --- | --- |
| `public/data/app/opportunities.json` | Flat unit dataset used by the main opportunity table, filters, and ranking. |
| `public/data/app/map_summary.json` | City, location, and project summaries used by the map view. |
| `public/data/app/projects/*.json` | Project-level detail files containing units, payment alternatives, market/rent references, and analysis fields. |
| `public/data/app/market.json` | Normalized market reference summary generated for transparency and auditability. Not required for the main UI flow. |

The runtime dataset is generated ahead of time. Once deployed, the app can be served as a static frontend.

---

## Data Pipeline

The data pipeline starts from sanitized, provider-neutral input files under `data-pipeline/input/`.

| Input | Purpose |
| --- | --- |
| `data-pipeline/input/raw_projects.json` | Structured TOKI PDF records: projects, units, square meters, floors, blocks, and payment alternatives. |
| `data-pipeline/input/market_results.json` | District-level sale and rent market references. |
| `data-pipeline/input/market_floor_results.json` | Floor-level sale market references. |
| `data-pipeline/input/market_floor_rent_results.json` | Floor-level rent market references. |

The build script merges these inputs into the generated runtime dataset.

```bash
npm run build:data
```

Generated outputs:

- `public/data/app/opportunities.json`
- `public/data/app/map_summary.json`
- `public/data/app/market.json`
- `public/data/app/projects/*.json`

Data refreshes require new sanitized inputs. Raw research artifacts, private collection files, local caches, credentials, and provider-specific unpublished files are outside the public repository scope.

---

## Payment Scenario Model

TOKI payment tables include the starting installment amount for each payment alternative. Some payment plans may be adjusted periodically according to civil servant salary increase rates.

The dashboard treats these values as starting installments and provides scenario analysis instead of presenting a fixed-payment assumption. Users can select an annual increase assumption; the app converts it into a semiannual compound adjustment and estimates:

- final installment,
- installment total,
- down-payment-inclusive total,
- estimated rent to initial installment ratio.

These projections are analytical scenarios, not official payment schedules.

---

## Data Limitations

Market and rent references are not available with equal coverage for every location and floor level. The build process applies a deterministic fallback model:

1. Use floor-level reference data when available.
2. Fall back to district-level reference data when floor-level data is missing.
3. Mark market or rent fields as missing when no suitable reference exists.

This keeps missing data visible and makes generated analysis reproducible.

---

## Dataset Integrity Checks

The current dataset is validated during the data build process.

Expected current summary:

```text
projects=259 units=18705 market={'available': 18705}
```

Current dataset facts:

| Metric | Value |
| --- | ---: |
| Projects | 259 |
| Units | 18,705 |
| Units with market availability | 18,705 |

If the project or unit count changes during a future refresh, verify the sanitized inputs first. If the change is intentional, update the guard checks in `scripts/build_app_data.py`.

---

## Project Structure

```text
toki-web/
|-- app/                         # Next.js routes
|   |-- analysis/[projectId]/     # Project and selected-unit analysis
|   |-- map/                      # Map view
|   `-- page.tsx                  # Main opportunity dashboard
|-- components/                   # Shared UI and map components
|-- lib/                          # Types and formatting helpers
|-- public/data/app/              # Generated static runtime data
|-- data-pipeline/
|   |-- input/                    # Sanitized rebuild inputs
|   `-- raw/                      # Local working area, ignored by git
|-- scripts/
|   `-- build_app_data.py         # Sanitized inputs -> static app JSON
|-- package.json
|-- package-lock.json
|-- next.config.mjs
|-- tsconfig.json
`-- README.md
```

---

## Getting Started

### Install dependencies

```bash
npm install
```

### Start the development server

```bash
npm run dev
```

Open:

| View | URL |
| --- | --- |
| Dashboard | `http://localhost:3000` |
| Map | `http://localhost:3000/map` |
| Project analysis | `http://localhost:3000/analysis/240` |
| Unit analysis | `http://localhost:3000/analysis/240?unit=240%3A33076227` |

---

## Development Commands

| Command | Description |
| --- | --- |
| `npm install` | Install dependencies. |
| `npm run dev` | Start the local Next.js development server. |
| `npm run build` | Build the production Next.js application. |
| `npm run start` | Start the production server after building. |

---

## Data Rebuild Commands

Regenerate static app data from sanitized inputs:

```bash
npm run build:data
```

Verify the frontend build:

```bash
npm run build
```

Recommended refresh flow:

```bash
npm run build:data
npm run build
```

---

## Deployment Notes

The frontend runtime is static-data driven and safe to deploy on standard Next.js hosting.

Deployment requirements:

- Include `public/data/app/`.
- Include the Next.js application files.
- Run `npm run build` before deployment.
- No runtime database is required.
- No runtime service key is required.
- No runtime external market or rent API is required.

For reproducible data builds, also include the sanitized files under `data-pipeline/input/`.

---

## What Is Included

This repository is intended to include:

- Next.js dashboard source code.
- TypeScript types and formatting utilities.
- Map and UI components.
- Python build script for converting sanitized inputs into static JSON.
- Generated static runtime data under `public/data/app/`.
- Sanitized provider-neutral pipeline inputs under `data-pipeline/input/`, when reproducibility is desired.
- Documentation for setup, rebuilds, deployment, and data hygiene.

---

## What Is Excluded

This repository is not intended to include:

- Raw research artifacts.
- Private collection files.
- Local caches.
- Provider-specific unpublished files.
- Environment-specific files.
- Dependency and build output folders such as `node_modules/` and `.next/`.
- Collection helpers that are not required for rebuilding from sanitized inputs.

---

## Compliance and Data Hygiene

The public dataset is designed around sanitized, provider-neutral files.

Data hygiene principles:

- Runtime data is generated before deployment.
- Frontend data access is limited to static JSON files.
- Raw collection history is separated from the public app.
- Sanitized inputs contain only normalized project, unit, market, and rent fields needed by the build.
- Missing market or rent data is represented explicitly.
- Generated output can be inspected directly as JSON for auditability.

This separation keeps the repository focused on the data product: the dashboard, normalized inputs, generated static outputs, and reproducible build logic.

---

## Troubleshooting

| Issue | Resolution |
| --- | --- |
| `Missing raw project parse data` | `data-pipeline/input/raw_projects.json` is missing. Add the sanitized TOKI PDF parse input. |
| `Expected 259 projects` | The project count changed. Verify the input dataset, then update `scripts/build_app_data.py` if the change is intentional. |
| `Expected 18705 units` | The unit count changed or parsing is incomplete. Verify the input files. |
| Map is empty | `public/data/app/map_summary.json` may be missing. Run `npm run build:data`. |
| Analysis page cannot find a project | `public/data/app/projects/{projectId}.json` is missing. Rebuild the app data. |
| Rent fields are empty for a unit | No floor-level or district-level rent reference exists for that unit's location. |

---

## Roadmap

- Add richer project-level rent analysis.
- Add optional charts for distribution and ranking views.
- Add dataset version metadata.
- Add exportable CSV views for filtered results.
- Add more explicit confidence indicators for market and rent references.
- Add tests for generated JSON schema validation.
- Add documentation for producing sanitized inputs from independent data sources.

---

## License

MIT License. See [LICENSE](LICENSE).
