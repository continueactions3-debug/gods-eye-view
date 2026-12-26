# Meta-AI room context — Project C-29

THE ROIN SHAKBI — Project C-29 is the primary project. This room coordinates
integration work; it is not a substitute for source owners, SRON approval, or
the repository's canonical data.

## Working boundaries

- Read root `00_COMMAND.md` before starting work.
- Keep the experiment workspace and C-29 distinct. Do not describe experiment
  files as merged or deployed.
- Preserve existing files and provenance. Prefer read-only adapters and
  isolated staging over direct edits to operational master data.
- Never invent live vessel positions, AIS status, port calls, cargo, or provider
  connectivity. Label unconfirmed information `PENDING_VERIFY`.
- Keep `AIS_PROVIDER_API_KEY` server-side and out of source control and browser
  bundles. Do not make provider calls until the endpoint, source, and use are
  approved.
- Treat `data/ports.geojson` as read-only. Inspect its actual feature schema and
  confirm a stable port ID before linking; preserve vessel positions separately
  from fixed port coordinates.
- Record each source ID/reference, observed and ingested timestamps, evidence
  class, verification status, and audit lineage.
- Report blockers and next steps explicitly. A prototype or test pass is not
  proof of production integration.
