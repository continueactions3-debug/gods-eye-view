import test from 'node:test';
import assert from 'node:assert/strict';
import {
  StagingRecordStore,
  buildCompositeKey,
  validateGpsEvidence,
  validateHold,
  validateIso6346,
  validateStagingRecord,
} from './phase4-validation.mjs';

function baseRecord(overrides = {}) {
  return {
    record_uid: 'CT-SC79-001',
    key: 'MRTU2300840|9157973|SC79',
    source_id: 'SRC-FILE-001',
    source_ref: 'Vessel And List Containe.xlsx / row 520',
    evidence_class: 'REPORTED',
    verification_status: 'PENDING_SOURCE_DOCUMENT',
    imo_number: '9157973',
    sc_no: 'SC79',
    container_no: 'MRTU2300840',
    ...overrides,
  };
}

test('composite key is container|IMO|SC', () => {
  assert.equal(
    buildCompositeKey({
      containerNo: 'MRTU 230084-0',
      imoNumber: '9157973',
      scNo: 'SC79',
    }),
    'MRTU 230084-0|9157973|SC79',
  );
});

test('SC80 and SC84 are mandatory holds', () => {
  assert.equal(validateHold({ sc_no: 'SC80' }).hold, true);
  assert.equal(validateHold({ sc_no: 'SC84' }).hold, true);
  assert.equal(validateHold({ sc_no: 'SC79' }).hold, false);
});

test('GPS evidence requires verified, confirmed, timestamped WGS84 data', () => {
  assert.deepEqual(
    validateGpsEvidence({
      source_id: 'SRC-WEB-001',
      source_ref: 'official source',
      observed_at_wita: '2026-12-03T12:00:00+08:00',
      lat: -0.710083,
      lon: 119.857217,
      evidence_class: 'VERIFIED',
      verification_status: 'CONFIRMED',
    }),
    { valid: true, reasons: [] },
  );
  assert.equal(
    validateGpsEvidence({
      source_id: 'SRC-0002',
      source_ref: 'candidate',
      lat: -0.710083,
      lon: 119.857217,
      evidence_class: 'REPORTED',
      verification_status: 'PENDING',
    }).valid,
    false,
  );
});

test('HOLD and identity conflicts cannot enter staging', () => {
  const sc80 = baseRecord({
    record_uid: 'VOY-SC80-02',
    key: '|9465473|SC80',
    sc_no: 'SC80',
  });
  assert.equal(validateStagingRecord(sc80).hold, true);
  assert.equal(validateHold(sc80).hold, true);
});

test('duplicate payload is idempotent and conflicting payload is rejected', () => {
  const store = new StagingRecordStore();
  const record = baseRecord();
  assert.equal(store.apply(record).status, 'CREATED');
  assert.equal(store.apply(record).status, 'IDEMPOTENT');
  assert.equal(
    store.apply({
      ...record,
      evidence_class: 'VERIFIED',
      verification_status: 'CONFIRMED',
    }).status,
    'CONFLICT',
  );
});

test('container check digit validation rejects malformed values', () => {
  assert.equal(validateIso6346('MRTU 230084-0'), true);
  assert.equal(validateIso6346('MRTU 230084-1'), false);
});

test('lineage and IMO validation reject untraceable or malformed records', () => {
  assert.equal(validateStagingRecord(baseRecord()).valid, true);
  assert.equal(
    validateStagingRecord(baseRecord({ source_ref: '', imo_number: '123' }))
      .valid,
    false,
  );
});
