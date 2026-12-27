import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  StagingRecordStore,
  buildCompositeKey,
  validateGpsEvidence,
  validateHold,
  validateIso6346,
  validateStagingRecord,
  validateWithPhase4Schema,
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
  assert.equal(
    validateGpsEvidence({
      source_id: 'SRC-WEB-001',
      source_ref: 'official source',
      observed_at_wita: '2026-02-30T12:00:00+08:00',
      lat: -0.710083,
      lon: 119.857217,
      evidence_class: 'VERIFIED',
      verification_status: 'CONFIRMED',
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

test('reported staged container IDs create an explicit ISO 6346 quarantine set', () => {
  const containers = [
    'MRTU2300840',
    'FCIU6089525',
    'MRTU2175883',
    'FCIU6078686',
    'SPNU3040579',
    'MRTU2374057',
    'DFSU3190680',
    'SMBU2318596',
    'MRTU2206644',
    'MRTU2191101',
    'MRTU2232031',
    'SPNU2883774',
    'SPNU2876923',
    'SMBU2316016',
    'SMBU2314292',
    'SMBU2318889',
    'SMBU2315452',
    'SMBU2318873',
    'SMBU2319036',
    'SMBU2320546',
  ];
  const invalid = containers.filter((container) => !validateIso6346(container));
  assert.deepEqual(invalid, [
    'MRTU2175883',
    'FCIU6078686',
    'SPNU3040579',
    'MRTU2374057',
    'SMBU2318596',
    'MRTU2206644',
    'MRTU2191101',
    'MRTU2232031',
    'SPNU2883774',
    'SPNU2876923',
    'SMBU2316016',
    'SMBU2314292',
    'SMBU2318889',
    'SMBU2315452',
    'SMBU2318873',
    'SMBU2319036',
    'SMBU2320546',
  ]);
});

test('JSON schema gates required fields and enum values', () => {
  assert.equal(validateWithPhase4Schema(baseRecord()).valid, true);
  assert.equal(
    validateWithPhase4Schema(
      baseRecord({
        evidence_class: 'NOT_A_CLASS',
      }),
    ).valid,
    false,
  );
  assert.equal(
    validateWithPhase4Schema(
      baseRecord({
        record_uid: '',
      }),
    ).valid,
    false,
  );
  assert.equal(
    validateWithPhase4Schema(
      baseRecord({
        record_uid: 123,
        source_id: 456,
        source_ref: 789,
      }),
    ).valid,
    false,
  );
});

test('lineage and IMO validation reject untraceable or malformed records', () => {
  assert.equal(validateStagingRecord(baseRecord()).valid, true);
  assert.equal(
    validateStagingRecord(baseRecord({ source_ref: '', imo_number: '123' }))
      .valid,
    false,
  );
  assert.doesNotThrow(() => validateStagingRecord(baseRecord({ sc_no: 80 })));
  assert.equal(validateStagingRecord(baseRecord({ sc_no: 80 })).valid, false);
});

test('DEL SQLite staging schema is executable and audit_log is append-only', () => {
  const directory = mkdtempSync(join(tmpdir(), 'del-phase4-'));
  const databasePath = join(directory, 'staging.sqlite');
  const db = new DatabaseSync(databasePath);
  try {
    const schema = readFileSync(
      new URL('../../schemas/DEL_SCHEMA_v1.sql', import.meta.url),
      'utf8',
    );
    db.exec(schema);
    db.prepare(
      `INSERT INTO audit_log (
        audit_id, timestamp_utc, actor, action, entity_type, entity_id,
        payload_json, prev_hash, row_hash
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      'AUD-001',
      '2026-12-26T21:00:00Z',
      'staging-test',
      'CREATE',
      'container',
      'CT-SC79-001',
      '{}',
      'GENESIS',
      'ROW-HASH',
    );
    assert.throws(
      () =>
        db
          .prepare(
            "UPDATE audit_log SET action='UPDATE' WHERE audit_id='AUD-001'",
          )
          .run(),
      /audit_log is append-only/,
    );
    assert.throws(
      () =>
        db
          .prepare(
            `INSERT INTO voyage_schedule (
              voyage_uid, sc_no, evidence_class, verification_status
            ) VALUES (?, ?, ?, ?)`,
          )
          .run('VOY-SC80-TEST', 'SC80', 'REPORTED', 'PENDING_CONFLICT'),
      /SC80\/SC84 are HOLD/,
    );
    assert.throws(
      () =>
        db
          .prepare(
            `INSERT INTO port_coordinate_candidate (
              candidate_id, evidence_class, verification_status,
              lat, lon, source_id, source_ref, observed_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            'PTC-TEST',
            'VERIFIED',
            'CONFIRMED',
            -0.7,
            119.8,
            null,
            null,
            null,
          ),
      /CHECK constraint failed/,
    );
    db.prepare(
      `INSERT INTO phase4_staging_record (
        composite_key, record_uid, payload_hash, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(
      'MRTU2300840|9157973|SC79',
      'CT-SC79-001',
      'ROW-HASH',
      'CREATED',
      '2026-12-26T21:00:00Z',
      '2026-12-26T21:00:00Z',
    );
    assert.throws(
      () =>
        db
          .prepare(
            `INSERT INTO phase4_staging_record (
              composite_key, record_uid, payload_hash, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .run(
            'MRTU2300840|9157973|SC79',
            'CT-SC79-001',
            'DIFFERENT-HASH',
            'CONFLICT',
            '2026-12-26T21:00:00Z',
            '2026-12-26T21:00:00Z',
          ),
      /UNIQUE constraint failed/,
    );
    assert.throws(
      () => db.prepare("DELETE FROM audit_log WHERE audit_id='AUD-001'").run(),
      /audit_log is append-only/,
    );
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
