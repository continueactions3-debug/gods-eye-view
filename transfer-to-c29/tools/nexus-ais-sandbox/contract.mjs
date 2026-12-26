const IMO_PATTERN = /^\d{7}$/;
const MMSI_PATTERN = /^\d{9,10}$/;
const EVIDENCE_CLASSES = new Set([
  'VERIFIED',
  'REPORTED',
  'ESTIMATED',
  'UNKNOWN',
]);
const VERIFICATION_STATUSES = new Set([
  'CONFIRMED',
  'PENDING',
  'CONFLICTED',
  'REJECTED',
  'UNKNOWN',
  'PENDING_VERIFY',
]);
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
export const MAX_POSITION_AGE_MS = 5 * 60 * 1000;
export const MAX_FUTURE_SKEW_MS = 60 * 1000;

export function validImo(value) {
  const imo = String(value ?? '').trim();
  if (!IMO_PATTERN.test(imo)) return false;
  const digits = [...imo].map(Number);
  const checksum = digits
    .slice(0, 6)
    .reduce((sum, digit, index) => sum + digit * (7 - index), 0);
  return checksum % 10 === digits[6];
}

function validTimestamp(value) {
  return (
    typeof value === 'string' &&
    ISO_TIMESTAMP.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}

function validCoordinates(lat, lon) {
  return (
    typeof lat === 'number' &&
    Number.isFinite(lat) &&
    lat >= -90 &&
    lat <= 90 &&
    typeof lon === 'number' &&
    Number.isFinite(lon) &&
    lon >= -180 &&
    lon <= 180
  );
}

function requiredText(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

export function readVesselMaster(document) {
  if (
    !document ||
    document.schema_version !== 1 ||
    !Array.isArray(document.records)
  ) {
    throw new Error('Vessel master must use schema_version 1 and a records array');
  }

  const byImo = new Map();
  for (const [index, raw] of document.records.entries()) {
    const record = raw && typeof raw === 'object' ? raw : {};
    if (!validImo(record.imo)) {
      throw new Error(`Vessel master record ${index + 1} has an invalid IMO`);
    }
    if (byImo.has(record.imo)) {
      throw new Error(`Vessel master has duplicate IMO ${record.imo}`);
    }
    if (
      !requiredText(record.source_id) ||
      !requiredText(record.source_ref) ||
      !validTimestamp(record.observed_at) ||
      !validTimestamp(record.updated_at) ||
      !EVIDENCE_CLASSES.has(record.evidence_class) ||
      !VERIFICATION_STATUSES.has(record.verification_status)
    ) {
      throw new Error(`Vessel master record ${index + 1} has invalid governance fields`);
    }
    if (
      record.evidence_class === 'VERIFIED' &&
      record.verification_status !== 'CONFIRMED'
    ) {
      throw new Error(
        `Vessel master record ${index + 1}: VERIFIED requires CONFIRMED`,
      );
    }
    if (record.mmsi != null && !MMSI_PATTERN.test(String(record.mmsi))) {
      throw new Error(`Vessel master record ${index + 1} has an invalid MMSI`);
    }

    byImo.set(record.imo, Object.freeze({ ...record }));
  }
  return byImo;
}

export function reconcileAisPayload(
  payload,
  {
    master,
    approvedSourceId,
    now = Date.now(),
    maxAgeMs = MAX_POSITION_AGE_MS,
    maxFutureSkewMs = MAX_FUTURE_SKEW_MS,
  },
) {
  if (
    !payload ||
    typeof payload !== 'object' ||
    payload.source_id !== approvedSourceId ||
    !Array.isArray(payload.records)
  ) {
    throw new Error('AIS provider response does not match the approved source contract');
  }

  const groupedByImo = new Map();
  for (const raw of payload.records) {
    const record = raw && typeof raw === 'object' ? raw : {};
    const imo = validImo(record.imo) ? record.imo : '';
    const group = groupedByImo.get(imo);
    if (group) group.push(record);
    else groupedByImo.set(imo, [record]);
  }

  const verified = [];
  let pendingCount = 0;
  for (const [imo, matches] of groupedByImo) {
    if (!imo || matches.length !== 1) {
      pendingCount += matches.length;
      continue;
    }
    const [record] = matches;
    const vessel = master.get(imo);
    const observedAtMs = validTimestamp(record.observed_at)
      ? Date.parse(record.observed_at)
      : NaN;
    const fresh =
      Number.isFinite(observedAtMs) &&
      observedAtMs <= now + maxFutureSkewMs &&
      now - observedAtMs <= maxAgeMs;
    const verifiedMaster =
      vessel?.evidence_class === 'VERIFIED' &&
      vessel?.verification_status === 'CONFIRMED';
    const matchingMmsi =
      !vessel?.mmsi ||
      !record.mmsi ||
      String(vessel.mmsi) === String(record.mmsi);
    if (
      !vessel ||
      !verifiedMaster ||
      !matchingMmsi ||
      !fresh ||
      !validCoordinates(record.lat, record.lon) ||
      !requiredText(record.source_ref)
    ) {
      pendingCount += 1;
      continue;
    }

    verified.push(
      Object.freeze({
        imo: vessel.imo,
        mmsi: vessel.mmsi ?? String(record.mmsi ?? ''),
        name: requiredText(vessel.name) ? vessel.name : 'Unnamed vessel',
        latitude: record.lat,
        longitude: record.lon,
        source_id: approvedSourceId,
        source_ref: record.source_ref,
        observed_at: record.observed_at,
        ingested_at: new Date(now).toISOString(),
        evidence_class: 'VERIFIED',
        verification_status: 'CONFIRMED',
      }),
    );
  }
  return Object.freeze({ verified: Object.freeze(verified), pendingCount });
}
