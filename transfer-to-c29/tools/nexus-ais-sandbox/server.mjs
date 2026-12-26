import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { fetchAisSnapshot } from './provider.mjs';
import { readVesselMaster } from './contract.mjs';

const directory = path.dirname(fileURLToPath(import.meta.url));
const masterPath = path.join(directory, 'vessel-master.json');
const indexPath = path.join(directory, 'index.html');
const masterDocument = JSON.parse(await readFile(masterPath, 'utf8'));
const master = readVesselMaster(masterDocument);
const verifiedMasterCount = [...master.values()].filter(
  (record) =>
    record.evidence_class === 'VERIFIED' &&
    record.verification_status === 'CONFIRMED',
).length;
const portText = String(process.env.AIS_SANDBOX_PORT ?? '4187');
const port = /^\d{1,5}$/.test(portText) ? Number(portText) : NaN;
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('AIS_SANDBOX_PORT must be an integer from 1 to 65535');
}

let cached = null;
let refreshInFlight = null;
const CACHE_MS = 30_000;

async function dashboardSnapshot() {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  if (!refreshInFlight) {
    refreshInFlight = fetchAisSnapshot({ master }).then((result) => {
      const value = {
        environment: 'SANDBOX',
        status: 'PENDING_VERIFY',
        providerStatus: result.status,
        reason: result.reason,
        verifiedCount: result.verified.length,
        pendingCount: result.pendingCount,
        records: result.verified,
        masterRecordCount: verifiedMasterCount,
      };
      cached = { at: Date.now(), value };
      return value;
    });
  }
  try {
    return await refreshInFlight;
  } finally {
    refreshInFlight = null;
  }
}

function respond(res, status, contentType, body) {
  res.writeHead(status, {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy':
      "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'",
    'Referrer-Policy': 'no-referrer',
  });
  res.end(body);
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  if (req.method !== 'GET') {
    respond(
      res,
      405,
      'application/json; charset=utf-8',
      JSON.stringify({ error: 'Method Not Allowed' }),
    );
    return;
  }
  if (url.pathname === '/' || url.pathname === '/index.html') {
    respond(res, 200, 'text/html; charset=utf-8', await readFile(indexPath));
    return;
  }
  if (url.pathname === '/dashboard.js') {
    respond(
      res,
      200,
      'text/javascript; charset=utf-8',
      await readFile(path.join(directory, 'dashboard.js')),
    );
    return;
  }
  if (url.pathname === '/api/dashboard') {
    try {
      respond(
        res,
        200,
        'application/json; charset=utf-8',
        JSON.stringify(await dashboardSnapshot()),
      );
    } catch {
      respond(
        res,
        503,
        'application/json; charset=utf-8',
        JSON.stringify({
          environment: 'SANDBOX',
          status: 'PENDING_VERIFY',
          reason: 'Sandbox data could not be loaded.',
          verifiedCount: 0,
          pendingCount: 0,
          records: [],
          masterRecordCount: 0,
        }),
      );
    }
    return;
  }
  respond(res, 404, 'text/plain; charset=utf-8', 'Not Found');
});

server.listen(port, '127.0.0.1', () => {
  console.log(`AIS sandbox dashboard: http://127.0.0.1:${port}`);
});

function close() {
  server.close(() => process.exit(0));
}
process.on('SIGINT', close);
process.on('SIGTERM', close);
