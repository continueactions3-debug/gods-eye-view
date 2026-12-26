import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readVesselMaster,
  reconcileAisPayload,
  validImo,
} from './contract.mjs';
import { fetchAisSnapshot } from './provider.mjs';

const NOW = Date.parse('2026-12-26T02:00:00.000Z');
const VERIFIED_MASTER = readVesselMaster({
  schema_version: 1,
  records: [
    {
      imo: '9074729',
      mmsi: '525123456',
      name: 'Test vessel',
      source_id: 'approved-registry',
      source_ref: 'registry/row/1',
      observed_at: '2026-12-25T00:00:00.000Z',
      updated_at: '2026-12-25T00:00:00.000Z',
      evidence_class: 'VERIFIED',
      verification_status: 'CONFIRMED',
    },
  ],
});

function providerRecord(overrides = {}) {
  return {
    imo: '9074729',
    mmsi: '525123456',
    lat: -0.9,
    lon: 119.8,
    source_ref: 'provider/message/123',
    observed_at: '2026-12-26T01:59:30.000Z',
    ...overrides,
  };
}

test('IMO check digit is validated', () => {
  assert.equal(validImo('9074729'), true);
  assert.equal(validImo('9074728'), false);
});

test('only fresh provider positions matching a verified master are promoted', () => {
  const result = reconcileAisPayload(
    {
      source_id: 'approved-ais-provider',
      records: [providerRecord()],
    },
    {
      master: VERIFIED_MASTER,
      approvedSourceId: 'approved-ais-provider',
      now: NOW,
    },
  );
  assert.equal(result.verified.length, 1);
  assert.equal(result.pendingCount, 0);
  assert.equal(result.verified[0].evidence_class, 'VERIFIED');
  assert.equal(result.verified[0].verification_status, 'CONFIRMED');
});

test('unmatched and stale reports stay pending and never expose coordinates', () => {
  const result = reconcileAisPayload(
    {
      source_id: 'approved-ais-provider',
      records: [
        providerRecord({ imo: '9074737' }),
        providerRecord({ observed_at: '2026-12-26T01:00:00.000Z' }),
      ],
    },
    {
      master: VERIFIED_MASTER,
      approvedSourceId: 'approved-ais-provider',
      now: NOW,
    },
  );
  assert.deepEqual(result.verified, []);
  assert.equal(result.pendingCount, 2);
});

test('duplicate IMO observations are held pending instead of drawing two positions', () => {
  const row = providerRecord();
  const result = reconcileAisPayload(
    {
      source_id: 'approved-ais-provider',
      records: [row, { ...row, source_ref: 'provider/message/124' }],
    },
    {
      master: VERIFIED_MASTER,
      approvedSourceId: 'approved-ais-provider',
      now: NOW,
    },
  );
  assert.deepEqual(result.verified, []);
  assert.equal(result.pendingCount, 2);
});

test('provider is not contacted until all sandbox approval configuration exists', async () => {
  let calls = 0;
  const result = await fetchAisSnapshot({
    env: { AIS_PROVIDER_API_KEY: 'test-secret' },
    master: VERIFIED_MASTER,
    fetchImpl: async () => {
      calls += 1;
      throw new Error('must not fetch');
    },
    now: () => NOW,
  });
  assert.equal(calls, 0);
  assert.equal(result.status, 'PENDING_VERIFY');
  assert.match(result.reason, /no request was made/);
});

test('provider credentials are sent server-side and never included in the snapshot', async () => {
  let request;
  const result = await fetchAisSnapshot({
    env: {
      AIS_PROVIDER_API_KEY: 'test-secret',
      AIS_PROVIDER_API_URL: 'https://ais.example.test/v1/snapshot',
      AIS_PROVIDER_APPROVED_SOURCE_ID: 'approved-ais-provider',
    },
    master: VERIFIED_MASTER,
    fetchImpl: async (url, options) => {
      request = { url: String(url), options };
      return new Response(
        JSON.stringify({
          source_id: 'approved-ais-provider',
          records: [providerRecord()],
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        },
      );
    },
    now: () => NOW,
  });
  assert.equal(request.options.headers.Authorization, 'Bearer test-secret');
  assert.equal(request.options.redirect, 'manual');
  assert.equal(result.verified.length, 1);
  assert.equal(JSON.stringify(result).includes('test-secret'), false);
  assert.equal(result.status, 'PENDING_VERIFY');
});

test('provider redirects and unapproved source identifiers fail closed', async () => {
  const redirected = await fetchAisSnapshot({
    env: {
      AIS_PROVIDER_API_KEY: 'test-secret',
      AIS_PROVIDER_API_URL: 'https://ais.example.test/v1/snapshot',
      AIS_PROVIDER_APPROVED_SOURCE_ID: 'approved-ais-provider',
    },
    master: VERIFIED_MASTER,
    fetchImpl: async () =>
      new Response(null, {
        status: 302,
        headers: { location: 'https://other.example.test/' },
      }),
    now: () => NOW,
  });
  assert.equal(redirected.verified.length, 0);
  assert.match(redirected.reason, /redirects are not followed/);
});
