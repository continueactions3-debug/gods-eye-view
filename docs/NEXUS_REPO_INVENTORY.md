# NEXUS repository inventory

Inventory snapshot: 5662 present files (5652 tracked at start of task plus 10 current non-ignored workspace files), 1 exact-content duplicate group spanning 2 paths, 240 repeated-basename groups, and 8 missing required inputs. This report excludes its own CSV and Markdown outputs to avoid self-referential entries.

The CSV beside this file lists every tracked and non-ignored untracked file in the checkout, classifies identical SHA-256 contents as `DUPLICATE_IDENTICAL`, other present files as `PRESENT_USABLE`, and absent integration prerequisites as `MISSING_REQUIRED_INPUT`. “Present/usable” means the file exists; it does not certify its contents, licensing, or production readiness.

## Exact duplicate contents

- `config/cctv_sources.austin.json` and `src/render/cesiumAllowList.json` have the same SHA-256 (`37517e5f3dc66819f61f5a7bb8ace1921282415f10551d2defa5c3eb0985b570`). Both are retained because their distinct paths may have separate call sites or ownership; no deletion was made.

Repeated basenames are not treated as duplicates unless their SHA-256 is identical.

## Missing inputs

- `00_COMMAND.md` — Authoritative repository instructions; absent at inventory time.
- `SRON_PHASE4_READINESS_v1_2_0_rev1.zip / official Gate A-D checklist` — Official gate criteria and sign-off evidence are not present in this checkout.
- `Google Drive / Sheets source IDs and access evidence` — No connected source IDs or access confirmation are present.
- `AIS provider contract, endpoint, and approved source ID` — Provider-specific protocol and SRON-approved source are absent; secrets intentionally remain unset.
- `Verified vessel master records` — tools/nexus-ais-sandbox/vessel-master.json is intentionally empty.
- `GitHub push permission confirmation` — No push operation or permission proof is available from this local checkout.
- `NEXUS_Integration_Starter_v0.2.zip` — Archive attachment is not present in this repository checkout.
- `HUB_PALU_META_AI_DROP.zip` — Archive attachment is not present in this repository checkout.

No live positions, credentials, or external access are inferred from this inventory.
