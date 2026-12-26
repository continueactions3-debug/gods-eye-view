import { createHash } from 'node:crypto';
import schema from '../../schemas/phase4-staging-record.schema.json' with { type: 'json' };

export const HOLD_SC = new Set(['SC80', 'SC84']);

export function buildCompositeKey({
  containerNo = null,
  imoNumber = null,
  scNo = null,
}) {
  return [
    typeof containerNo === 'string' ? containerNo.trim() : '',
    typeof imoNumber === 'string' ? imoNumber.trim() : '',
    typeof scNo === 'string' ? scNo.trim() : '',
  ].join('|');
}

export function validateImo(value) {
  return typeof value === 'string' && /^\d{7}$/.test(value);
}

export function validateWitaTimestamp(value) {
  if (typeof value !== 'string') return false;
  const match =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?\+08:00$/.exec(
      value,
    );
  if (!match) return false;
  const [, year, month, day, hour, minute, second] = match;
  const monthNumber = Number(month);
  const dayNumber = Number(day);
  const hourNumber = Number(hour);
  const minuteNumber = Number(minute);
  const secondNumber = Number(second);
  if (
    monthNumber < 1 ||
    monthNumber > 12 ||
    dayNumber < 1 ||
    dayNumber > 31 ||
    hourNumber > 23 ||
    minuteNumber > 59 ||
    secondNumber > 59
  ) {
    return false;
  }
  const daysInMonth = new Date(
    Date.UTC(Number(year), monthNumber, 0),
  ).getUTCDate();
  return dayNumber <= daysInMonth;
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
  const scNo = typeof record?.sc_no === 'string' ? record.sc_no.trim() : null;
  return HOLD_SC.has(scNo)
    ? { hold: true, reason: `${scNo} identity/conflict requires review` }
    : { hold: false, reason: null };
}

export function validateWithPhase4Schema(record) {
  const reasons = [];
  for (const field of schema.required || []) {
    if (
      record?.[field] === undefined ||
      record?.[field] === null ||
      record?.[field] === ''
    ) {
      reasons.push(`missing required field: ${field}`);
    }
  }

  for (const [field, rule] of Object.entries(schema.properties || {})) {
    const value = record?.[field];
    if (value === undefined || value === null) continue;
    if (rule.type !== undefined) {
      const allowedTypes = Array.isArray(rule.type) ? rule.type : [rule.type];
      const actualType =
        value === null
          ? 'null'
          : typeof value === 'number'
            ? 'number'
            : typeof value === 'string'
              ? 'string'
              : typeof value === 'boolean'
                ? 'boolean'
                : Array.isArray(value)
                  ? 'array'
                  : 'object';
      if (!allowedTypes.includes(actualType)) {
        reasons.push(`${field} must be of type ${allowedTypes.join(' or ')}`);
        continue;
      }
    }
    if (
      typeof value === 'string' &&
      rule.minLength !== undefined &&
      value.length < rule.minLength
    ) {
      reasons.push(`${field} must have at least ${rule.minLength} characters`);
    }
    if (Array.isArray(rule.enum) && !rule.enum.includes(value)) {
      reasons.push(`${field} must be one of ${rule.enum.join(', ')}`);
    }
    if (rule.const !== undefined && value !== rule.const) {
      reasons.push(`${field} must equal ${rule.const}`);
    }
    if (
      rule.pattern &&
      typeof value === 'string' &&
      !new RegExp(rule.pattern).test(value)
    ) {
      reasons.push(`${field} does not match the schema pattern`);
    }
    if (typeof value === 'number') {
      if (rule.minimum !== undefined && value < rule.minimum) {
        reasons.push(`${field} is below ${rule.minimum}`);
      }
      if (rule.maximum !== undefined && value > rule.maximum) {
        reasons.push(`${field} exceeds ${rule.maximum}`);
      }
    }
  }
  return { valid: reasons.length === 0, reasons };
}

export function validateStagingRecord(record) {
  const reasons = [];
  const schemaResult = validateWithPhase4Schema(record);
  if (!schemaResult.valid) reasons.push(...schemaResult.reasons);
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
  const scNo = typeof record?.sc_no === 'string' ? record.sc_no.trim() : null;
  if (HOLD_SC.has(scNo)) {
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
