# Data Pipeline

Sanitized input layer for rebuilding the static JSON datasets used by the TOKI Open-Sale Housing Intelligence Dashboard.

This folder is part of the reproducible data build process. It is not used directly by the frontend at runtime.

---

## Overview

The dashboard is powered by generated JSON files under `public/data/app/`. Those files are produced from sanitized, provider-neutral inputs stored in `data-pipeline/input/`.

The pipeline keeps the public app focused on normalized data:

- structured TOKI project and unit records,
- district-level market and rent references,
- floor-level market references,
- floor-level rent references,
- generated static datasets for the Next.js frontend.

Raw research artifacts, private collection files, local caches, credentials, and provider-specific unpublished files are outside the public pipeline scope.

---

## Folder Layout

```text
data-pipeline/
|-- input/   # Sanitized inputs used by npm run build:data
`-- raw/     # Local working area, ignored by git
```

The frontend does not read from this folder. Runtime data is read from `public/data/app/`.

---

## Sanitized Inputs

`input/` contains the canonical rebuild inputs.

| File | Purpose |
| --- | --- |
| `raw_projects.json` | Structured TOKI PDF records: projects, units, square meters, floors, blocks, and payment alternatives. |
| `market_results.json` | District-level sale and rent market references. |
| `market_floor_results.json` | Floor-level sale market references. |
| `market_floor_rent_results.json` | Floor-level rent market references. |

These files should contain only the normalized fields needed by `scripts/build_app_data.py`.

---

## Generated Outputs

Running the data build writes static frontend datasets to `public/data/app/`.

| Output | Purpose |
| --- | --- |
| `public/data/app/opportunities.json` | Flat unit list for the main dashboard, filters, and opportunity ranking. |
| `public/data/app/map_summary.json` | Map-ready city, location, and project summaries. |
| `public/data/app/projects/*.json` | Project detail files with unit data, payment alternatives, market/rent references, and analysis fields. |
| `public/data/app/market.json` | Normalized market reference summary for transparency and auditing. |

---

## Rebuild Commands

From the repository root:

```bash
npm run build:data
```

Then verify the application build:

```bash
npm run build
```

Recommended refresh flow:

```bash
npm run build:data
npm run build
```

---

## Dataset Integrity Checks

The current build script validates the expected dataset size.

Expected current summary:

```text
projects=259 units=18705 market={'available': 18705}
```

| Metric | Value |
| --- | ---: |
| Projects | 259 |
| Units | 18,705 |
| Units with market availability | 18,705 |

If these numbers change after a data refresh, inspect the sanitized inputs first. If the change is expected, update the guard checks in `scripts/build_app_data.py`.

---

## Data Preparation Workflow

The public pipeline starts from sanitized input files.

High-level preparation flow:

```text
TOKI PDF-derived records
        |
        v
Sanitized project/unit JSON
        |
        +---- district-level market/rent references
        |
        +---- floor-level sale/rent references
        |
        v
Python build script
        |
        v
Generated static app JSON
```

Typical refresh steps:

1. Parse the latest TOKI open-sale PDFs into structured project and unit records.
2. Normalize locations into province, district, and place metadata.
3. Prepare district-level sale and rent references.
4. Prepare floor-level sale and rent references.
5. Sanitize the inputs into the provider-neutral files under `data-pipeline/input/`.
6. Run `npm run build:data`.
7. Run `npm run build`.
8. Spot-check generated project files under `public/data/app/projects/`.

---

## Input Hygiene

The input format is intentionally narrow. It should contain only the fields required to rebuild the public dashboard.

Recommended principles:

- Keep files provider-neutral.
- Keep only normalized project, unit, market, and rent fields.
- Avoid environment-specific metadata.
- Keep raw working files separate from sanitized inputs.
- Represent missing market or rent values explicitly as `null`.
- Prefer deterministic generated output so changes are reviewable.

---

## Local Raw Workspace

`data-pipeline/raw/` is a local working area for temporary or historical collection outputs.

Example local files:

- `market_district_raw.json`
- `market_district_raw.csv`
- `market_floor_raw.json`
- `market_floor_raw.csv`
- `market_floor_rent_raw.json`

This folder is ignored by git. It is useful during data refresh work, but it is not part of the reproducible public app dataset.

---

## Relationship to the Frontend

The frontend runtime depends on generated files in `public/data/app/`, not on `data-pipeline/input/` or `data-pipeline/raw/`.

This separation allows:

- static deployment,
- simple hosting,
- auditable generated JSON,
- reproducible rebuilds from sanitized inputs,
- no runtime dependency on the data collection process.

---

## Troubleshooting

| Issue | Resolution |
| --- | --- |
| `Missing raw project parse data` | Add `data-pipeline/input/raw_projects.json`. |
| `Expected 259 projects` | The project count changed. Verify the refreshed input data. |
| `Expected 18705 units` | The unit count changed or the PDF parse input is incomplete. |
| Generated app data is missing | Run `npm run build:data`. |
| Map is empty | Check that `public/data/app/map_summary.json` exists. |
| Project analysis fails | Check that `public/data/app/projects/{projectId}.json` exists. |
| Rent values are null | No matching district-level or floor-level rent reference exists for that unit. |

---

## Notes for Future Work

- Add JSON schema validation for pipeline inputs.
- Add dataset version metadata.
- Add automated integrity tests for generated project files.
- Add CSV export generation for selected summary tables.
- Document independent public data sources that can be mapped into the same sanitized input format.
