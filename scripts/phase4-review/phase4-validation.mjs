import { createHash } from 'node:crypto';

export const HOLD_SC = new Set(['SC80', 'SC84']);

export function buildCompositeKey({
  containerNo = null,
  imoNumber = null,
  scNo = null,
}) {
  return [
    containerNo?.trim() || '',
    imoNumber?.trim() || '',
    scNo?.trim() || '',
  ].join('|');
}

export function validateImo(value) {
  return typeof value === 'string' && /^\d{7}$/.test(value);
}

export function validateWitaTimestamp(value) {
  if (typeof value !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}T.+\+08:00$/.test(value)) return false;
  const normalized = value.slice(0, -6);
  const date = new Date(normalized);
  return Number.isFinite(date.getTime());
}

export function validateCoordinate(lat, lon) {
  return (
    typeof lat === 'number' &&
    typeof lon === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

export function validateIso6346(containerNo) {
  if (typeof containerNo !== 'string') return false;
  const compact = containerNo
    .toUpperCase()
    .replace(/\s+/g, '')
    .replaceAll('-', '');
  if (!/^[A-Z]{4}\d{7}$/.test(compact)) return false;
  const letterValues = {
    A: 10,
    B: 12,
    C: 13,
    D: 14,
    E: 15,
    F: 16,
    G: 17,
    H: 18,
    I: 19,
    J: 20,
    K: 21,
    L: 23,
    M: 24,
    N: 25,
    O: 26,
    P: 27,
    Q: 28,
    R: 29,
    S: 30,
    T: 31,
    U: 32,
    V: 34,
    W: 35,
    X: 36,
    Y: 37,
    Z: 38,
  };
  const payload = compact.slice(0, 10);
  let sum = 0;
  for (let index = 0; index < payload.length; index++) {
    const value = letterValues[payload[index]] ?? Number(payload[index]);
    if (!Number.isFinite(value)) return false;
    sum += value * 2 ** index;
  }
  const check = (10 - (sum % 11)) % 10;
  return check === Number(compact[10]);
}

export function validateGpsEvidence(record) {
  const reasons = [];
  if (!record?.source_id) reasons.push('missing source_id');
  if (!record?.source_ref) reasons.push('missing source_ref');
  if (!validateWitaTimestamp(record?.observed_at_wita)) {
    reasons.push('missing or invalid observed_at_wita');
  }
  if (!validateCoordinate(record?.lat, record?.lon)) {
    reasons.push('missing or invalid WGS84 coordinates');
  }
  if (record?.evidence_class !== 'VERIFIED') {
    reasons.push('GPS evidence is not VERIFIED');
  }
  if (record?.verification_status !== 'CONFIRMED') {
    reasons.push('GPS evidence is not CONFIRMED');
  }
  return { valid: reasons.length === 0, reasons };
}

export function validateHold(record) {
  const scNo = record?.sc_no?.trim();
  return HOLD_SC.has(scNo)
    ? { hold: true, reason: `${scNo} identity/conflict requires review` }
    : { hold: false, reason: null };
}

export function validateStagingRecord(record) {
  const reasons = [];
  if (!record?.record_uid) reasons.push('missing record_uid');
  if (!record?.source_id) reasons.push('missing source_id');
  if (!record?.source_ref) reasons.push('missing source_ref');
  if (!record?.evidence_class) reasons.push('missing evidence_class');
  if (!record?.verification_status) reasons.push('missing verification_status');
  if (!record?.key || record.key.split('|').length !== 3) {
    reasons.push('invalid composite key');
  }
  if (record?.imo_number != null && !validateImo(record.imo_number)) {
    reasons.push('IMO must contain seven digits');
  }
  if (record?.lat != null || record?.lon != null) {
    const gps = validateGpsEvidence(record);
    if (!gps.valid) reasons.push(...gps.reasons);
  }
  if (HOLD_SC.has(record?.sc_no?.trim())) {
    return {
      valid: false,
      reasons: [...reasons, 'record is on HOLD'],
      hold: true,
    };
  }
  return { valid: reasons.length === 0, reasons, hold: false };
}

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.keys(value)
      .sort()
      .reduce((result, key) => {
        result[key] = canonicalize(value[key]);
        return result;
      }, {});
  }
  return value;
}

export function stableRecordHash(record) {
  return createHash('sha256')
    .update(JSON.stringify(canonicalize(record)))
    .digest('hex');
}

export class StagingRecordStore {
  constructor() {
    this.records = new Map();
  }

  apply(record) {
    const validation = validateStagingRecord(record);
    if (!validation.valid) {
      return {
        status: validation.hold ? 'HOLD' : 'REJECTED',
        reasons: validation.reasons,
      };
    }
    const hash = stableRecordHash(record);
    const existing = this.records.get(record.key);
    if (!existing) {
      this.records.set(record.key, { hash, record });
      return { status: 'CREATED', hash };
    }
    if (existing.hash === hash) {
      return { status: 'IDEMPOTENT', hash };
    }
    return {
      status: 'CONFLICT',
      reasons: ['same composite key has conflicting payload'],
      hash,
    };
  }
}
