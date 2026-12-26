# Transfer package for THE ROIN SHAKBI — Project C-29

This is a staging manifest for moving selected, sandbox-validated work into the
confirmed primary project. The current workspace remote is
`https://github.com/continueactions3-debug/gods-eye-view` on branch `main`;
that repository is an experiment room, not the C-29 home. No PR or push to this
workspace is part of this transfer.

The destination repository was not mounted here. Its contents, owners, push
permissions, and `data/ports.geojson` schema have not been independently
verified. Treat every destination path below as a proposed placement, and
preserve destination files when applying the package.

## Files changed in the experiment workspace

| Workspace path | Disposition | C-29 destination / reason |
|---|---|---|
| `.env.example` | Move additions only | Merge the three blank `AIS_PROVIDER_*` placeholders from `transfer-to-c29/.env.example.additions`; do not replace C-29's existing file. |
| `package.json` | Move script additions only | Merge the two sandbox scripts from `transfer-to-c29/package.json.scripts.additions.json`; do not replace C-29's package manifest. |
| `AI_CONTEXT.md` | Stay in experiment room | Generated from the task prompt because this workspace lacked `00_COMMAND.md`; it is not authoritative C-29 context. Use the new `rooms/meta-ai/AI_CONTEXT.md` instead. |
| `docs/NEXUS_REPO_INVENTORY.csv` | Move | `docs/NEXUS_REPO_INVENTORY.csv`; a checksum inventory of the experiment checkout, not a C-29 inventory. Re-run it for C-29 after transfer. |
| `docs/NEXUS_REPO_INVENTORY.md` | Move | `docs/NEXUS_REPO_INVENTORY.md`; retain its scope and missing-input caveats. |
| `docs/SRON_GATE_RESULTS.md` | Stay in experiment room | Provisional fail-closed report only; official SRON Gate A-D criteria were unavailable. Do not treat it as C-29 approval evidence. |
| `tools/nexus-ais-sandbox/README.md` | Move | `tools/nexus-ais-sandbox/README.md`. |
| `tools/nexus-ais-sandbox/contract.mjs` | Move | `tools/nexus-ais-sandbox/contract.mjs`. |
| `tools/nexus-ais-sandbox/dashboard.js` | Move | `tools/nexus-ais-sandbox/dashboard.js`. |
| `tools/nexus-ais-sandbox/index.html` | Move | `tools/nexus-ais-sandbox/index.html`. Standalone dashboard; local sandbox smoke test returned HTTP 200. |
| `tools/nexus-ais-sandbox/provider.mjs` | Move | `tools/nexus-ais-sandbox/provider.mjs`. |
| `tools/nexus-ais-sandbox/provider.test.mjs` | Move | `tools/nexus-ais-sandbox/provider.test.mjs`. |
| `tools/nexus-ais-sandbox/server.mjs` | Move | `tools/nexus-ais-sandbox/server.mjs`. |
| `tools/nexus-ais-sandbox/vessel-master.json` | Move | `tools/nexus-ais-sandbox/vessel-master.json`; intentionally empty, no verified vessel data was supplied. |

No changed file is marked for deletion. The package keeps original notices and
does not replace C-29 files. Files to create for the destination are included
under `transfer-to-c29/00_COMMAND.md` and
`transfer-to-c29/rooms/meta-ai/`.

## Proposed destination layout

```text
C-29/
  00_COMMAND.md
  rooms/
    meta-ai/
      AI_CONTEXT.md
      README.md
  docs/
    NEXUS_REPO_INVENTORY.csv
    NEXUS_REPO_INVENTORY.md
  tools/
    nexus-ais-sandbox/
      README.md
      contract.mjs
      dashboard.js
      index.html
      provider.mjs
      provider.test.mjs
      server.mjs
      vessel-master.json
```

Merge the `.env.example` additions and `package.json` script additions instead
of copying over those destination files.

## Relationship to `data/ports.geojson`

`data/ports.geojson` was not present in this workspace and the C-29 copy was not
inspected. Before linking the sandbox to it:

1. Read the actual GeoJSON feature IDs and properties in C-29. Prefer a stable
   port identifier (`feature.id` or a confirmed `properties.port_id`) only
   after its uniqueness and ownership are confirmed.
2. Keep `data/ports.geojson` read-only. Add a foreign-key reference such as
   `port_id` to a reviewed port-call or voyage record; do not copy/overwrite
   port master features.
3. Keep the port's fixed coordinates separate from a vessel's AIS position.
   Never use a port coordinate as a vessel position or infer a port call from
   proximity alone.
4. If there is no stable ID, multiple candidates, or unverified coordinates,
   keep the relationship `PENDING_VERIFY` and request a reviewed mapping. Do
   not join by fuzzy port name or guessed coordinates.
5. Preserve source ID, source reference, observation time, ingestion time,
   evidence class, verification status, and audit lineage on every relationship.

This is an integration procedure, not evidence that the join has been made.

## Validation and blockers

- The isolated sandbox contract tests passed (7 tests), formatting passed, and
  local dashboard/API smoke checks returned HTTP 200 with an empty
  `PENDING_VERIFY` payload.
- The main application build and package-boundary check were killed with exit
  137. Do not treat this transfer as a verified production build.
- Gate A-D are `FAIL / NOT DEMONSTRATED` in the provisional experiment report
  because the authoritative checklist and approval evidence were unavailable.
- No Google Drive access, provider endpoint/key/source approval, C-29 push
  access, or production deployment was verified.
