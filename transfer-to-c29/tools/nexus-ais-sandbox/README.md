# NEXUS AIS sandbox

This local-only prototype keeps the existing God's Eye View AISStream feed
separate. It does not configure or deploy a production provider, and its banner
remains `PENDING_VERIFY`.

## Run locally

1. Copy `.env.example` to `.env`.
2. Keep the AIS sandbox values blank until SRON approves a provider and source.
3. Run `npm run sandbox:ais` and open <http://127.0.0.1:4187>.
4. Run `npm run test:sandbox:ais` for offline contract tests.

The server binds only to loopback. A provider request is made only when
`AIS_PROVIDER_API_KEY`, `AIS_PROVIDER_API_URL`, and
`AIS_PROVIDER_APPROVED_SOURCE_ID` are all set. The URL must be HTTPS, redirects
are rejected, the response is time/size limited, and the key is sent only in a
server-side `Authorization` header. The provider contract is JSON containing
`source_id` and a `records` array; each row needs IMO, coordinates,
`source_ref`, and an ISO `observed_at` timestamp.

`vessel-master.json` is intentionally empty. Entries must include source
lineage and UTC timestamps; only `VERIFIED` + `CONFIRMED` master records with
fresh, matching provider observations can appear in the table. Pending and
stale observations are counted but their coordinates are never returned to the
dashboard. A populated master or configured provider is not evidence that
Google Drive or production access is connected.

`AIS_PROVIDER_APPROVED_SOURCE_ID` must remain blank until SRON confirms the
provider/source and required governance gates. This sandbox does not mark
operational integration complete, even if a provider response is received.
