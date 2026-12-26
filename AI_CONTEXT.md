# AI Context

## Source and limitation

This context was created from the repository owner's explicit instructions in the
current task because `00_COMMAND.md` was not present at the repository root.
It is not a substitute for `00_COMMAND.md`. Reconcile it with that file when the
authoritative command file is available.

## Repository work rules

- Work only in this repository and preserve existing files, history, licenses,
  credits, and source attribution.
- Keep all vessel and AIS integration in a sandbox. Never invent live positions,
  vessel status, connectivity, or provider data.
- Do not put provider credentials in source control. Use the
  `AIS_PROVIDER_API_KEY` environment variable and document its placeholder in
  `.env.example`.
- Only show verified data as verified. Mark unconfirmed data
  `PENDING_VERIFY`; keep schedules, reports, estimates, and live AIS distinct.
- Do not claim production integration or completion until Google Drive access
  and required repository permissions have been confirmed.
- Evaluate SRON Gates A-D and report each as PASS or FAIL with evidence and
  reasons. Do not mark a gate passed without its required evidence.
- Inventory repository files as usable, duplicate, or missing. Preserve
  originals and explain any conflict resolution.
- If an authoritative instruction or required evidence is missing, record the
  limitation and continue only with work supported by the available instructions
  and evidence.
