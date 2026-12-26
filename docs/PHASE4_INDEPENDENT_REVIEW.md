# SRON Central Hub × Hub Palu — Phase 4 Independent Review

## Review scope

- Branch: `phase4-sron-hub-palu-review`
- Base: `main`
- HEAD before changes: `2e4df1120`
- Repository: `continueactions3-debug/gods-eye-view`
- This review does not modify an original workbook or deploy to production.

## Repository architecture

The repository is a Vite/Vue 3 geospatial console with Node/Vite server providers. It has
three relevant existing areas:

- AIS transport and cache: `server/providers/vessels/`
- Vessel display and ingestion: `src/layers/vessels/` and `src/data/aisLiveVessels.js`
- Existing coordinate range rejection: `isAvailableAisPosition()` rejects non-finite coordinates
  and AIS unavailable values above the WGS84 range.

No SRON/HUB PALU Apps Script project, Google Sheet integration, ZONE B staging workbook, or
Phase 4 application module existed in the Git index before this branch. The repository is
the public `gods-eye-view` application, not an initialized warehouse/logistics application.

## Apps Script integration audit

The attached vessel-tracking source describes:

- `FORECAST_ID`: `1oLF2GEGppg7HV8OFd89KlY5sBIdEgzjR9gIP0qg2yeM`
- `MASTER_ID`: `1SArwqwLR0TsIff0G1H3rzyikrv55lh4FxIMhqz-iO4U`
- sheet names `LIVE_TRACKER`, `VESSEL_SCHEDULE`, and `Forecast Matrix`
- a VesselFinder API key stored in script configuration
- direct reads/writes to the master workbook
- time-based trigger creation

The script is **not deployable as a Phase 4 staging integration**:

- the VesselFinder key is a placeholder;
- placeholder-key fallback fabricates vessel coordinates;
- fallback rows assign unverified coordinates to FATIMA III, KALABAHI, and KELIMUTU;
- SC80/SC84 hold logic is absent;
- it writes to the master workbook instead of a new staging-only workbook;
- it has no append-only audit chain or conflict check;
- it overwrites direct cells without data-lineage records;
- it does not implement immutable composite-key idempotency.

No Google credentials or workbook access were used. No production workbook was opened or changed.

## Spreadsheet mapping

The attached staging workbook identifies 16 tabs. The operational staging mapping relevant to
Phase 4 is:

| Tab                        | Purpose                                           |
| -------------------------- | ------------------------------------------------- |
| `00_START_HERE`            | Read-only package status and truth rules          |
| `04_VOYAGE_STAGING`        | Voyage schedule rows                              |
| `05_CONTAINER_STAGING`     | Container, seal, warehouse and source-row staging |
| `09_PORT_MASTER`           | Canonical Pantoloan/Surabaya port codes           |
| `10_PORT_COORD_CANDIDATES` | Unverified coordinate candidates only             |
| `11_DATA_CONFLICTS`        | SC80, SC84 and other open conflicts               |
| `12_DATA_DICTIONARY`       | Record key and evidence rules                     |
| `13_ALERT_RULES`           | Proposed and active staging gates                 |
| `14_TEST_PLAN`             | Local test scope and blocked external tests       |
| `15_IMPLEMENTATION_STATUS` | Staging status and unresolved access              |

Canonical rules:

- ZONE A is read-only.
- ZONE B is staging-only.
- ZONE C is reviewed output.
- Composite key is `CONTAINER|IMO|SC`.
- Destination remains `SURABAYA / TANJUNG PERAK`.
- Supplier mapping remains `PROPOSAL_PENDING_APPROVAL`.
- SC80 and SC84 remain HOLD.
- `IDPTL` is canonical UN/LOCODE for Pantoloan; `IDPLW` is provider/terminal code.
- Schedule ETD/ETA is not AIS ETA.

No coordinate is operational in the staging workbook: Pantoloan candidates are unverified, and
Surabaya has no accepted coordinate.

## Six-component validation

| Component                       | Result      | Actual evidence                                                                                                                                                                                                                                                                        |
| ------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JSON Schema Validation          | **FAIL**    | The attachment contains SQL constraints and a workbook dictionary, but no repository runtime JSON Schema validator was previously present. The branch adds a JSON Schema and a focused runtime gate, but end-to-end schema validation against Apps Script requests is not implemented. |
| GPS Evidence Validation         | **FAIL**    | Existing AIS code rejects unavailable/range-invalid AIS values. The attached script fabricates or assigns fallback vessel coordinates and has no verified/confirmed/timestamped source gate.                                                                                           |
| HOLD Protection: SC80 / SC84    | **PASS**    | Local tests prove both SC values return HOLD and cannot enter the staging store.                                                                                                                                                                                                       |
| Idempotency & Conflict Handling | **PASS**    | Local tests prove duplicate payloads are idempotent and the same composite key with a conflicting payload returns `CONFLICT`.                                                                                                                                                          |
| Apps Script Authentication      | **BLOCKED** | No Google account, staging spreadsheet, deployment project, OAuth grant, or script identity is available; no credential or trigger was created.                                                                                                                                        |
| Data Lineage & Row Reference    | **FAIL**    | Existing staging workbook mapping includes source-row references, but the attached Apps Script writes direct sheet cells and does not append source/row/provenance/audit data.                                                                                                         |

## Test evidence

```text
node --test scripts/phase4-review/phase4-validation.test.mjs
7 tests passed, 0 failed

node --test server/providers/vessels/ais-store.test.mjs
36 tests passed, 0 failed
```

The existing AIS suite proves that positions `lat=91, lon=181` are unavailable and are not stored
as vessel positions. The Phase 4 suite proves WGS84/timestamp evidence gates, SC holds,
composite-key idempotency/conflict behavior, basic container validation, and lineage validation.

## Outstanding blockers

- Apps Script execution identity and OAuth authorization are unavailable.
- The staging Google spreadsheet, ZONE B sheet IDs and ZONE C destination are not authorized or
  present in the workspace.
- No live AIS feed, timestamped VesselFinder response, or AIS evidence bundle is attached.
- SC80 and SC84 need official booking/B/L or IMO evidence.
- SC85/SC86 plan conflicts require source-document reconciliation.
- The original source workbook attachment is not present in Git and was not opened for writes.
- Production deployment remains prohibited.

## Changed files

- `schemas/phase4-staging-record.schema.json`
- `scripts/phase4-review/phase4-validation.mjs`
- `scripts/phase4-review/phase4-validation.test.mjs`
- `docs/PHASE4_INDEPENDENT_REVIEW.md`

No original source workbook or source data was changed.

## Pull request

Draft for ChatGPT independent review: https://github.com/continueactions3-debug/gods-eye-view/pull/2
