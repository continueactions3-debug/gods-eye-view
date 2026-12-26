# 00_COMMAND — THE ROIN SHAKBI, Project C-29

## Project authority

- THE ROIN SHAKBI — Project C-29 is the sole primary project.
- The `continueactions3-debug/gods-eye-view` workspace is an experiment room
  only. Do not describe it as the project home and do not open a PR into it.
- Read `rooms/meta-ai/AI_CONTEXT.md` before work in the meta-AI room.
- Preserve existing work, history, licenses, credits, and source attribution.
  Do not overwrite or delete destination files without an authorized decision.

## Data integrity and operations

- Do not invent vessel positions, vessel status, AIS connectivity, port calls,
  shipment facts, or live provider results.
- Mark unconfirmed data `PENDING_VERIFY`. Keep provider observations, reports,
  estimates, schedules, and confirmed facts distinct.
- Do not put provider credentials in code or browser bundles. Keep credentials
  server-side in environment variables; use `AIS_PROVIDER_API_KEY`.
- Keep AIS and vessel integration in a sandbox until SRON approval and source
  access are documented. Do not claim production completion based on a local
  prototype or a successful smoke test.
- Treat `data/ports.geojson` as the destination port master and read-only input.
  Inspect its actual schema before linking records. Use only a confirmed stable
  identifier; never join by guessed name or coordinates.
- Keep port coordinates separate from vessel AIS positions. Preserve source
  lineage, timestamps, evidence class, verification status, and audit history.
- If an integration prerequisite, identity, permission, or source mapping is
  missing, document the gap and keep the affected result `PENDING_VERIFY`.

## Reviews and release

- Record SRON Gate A-D outcomes individually with evidence and reasons.
- Do not mark a gate PASS without the official criteria and required sign-off.
- Test in isolated staging first. Production use requires approved provider
  rights, credentials, data access, security review, and authorized release.
