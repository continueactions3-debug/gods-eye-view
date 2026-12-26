import { reconcileAisPayload } from './contract.mjs';

const TIMEOUT_MS = 10_000;
const MAX_RESPONSE_BYTES = 1_000_000;

function providerConfig(env) {
  const apiUrl = String(env.AIS_PROVIDER_API_URL ?? '').trim();
  const apiKey = String(env.AIS_PROVIDER_API_KEY ?? '').trim();
  const approvedSourceId = String(
    env.AIS_PROVIDER_APPROVED_SOURCE_ID ?? '',
  ).trim();
  if (!apiUrl || !apiKey || !approvedSourceId) return null;

  const url = new URL(apiUrl);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.hash ||
    url.search
  ) {
    throw new Error('AIS provider URL must be an HTTPS endpoint without credentials or query parameters');
  }
  return { url, apiKey, approvedSourceId };
}

async function readCappedBody(response, maxBytes) {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel();
        throw new Error('AIS provider response exceeds the size limit');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

export async function fetchAisSnapshot({
  env = process.env,
  master,
  fetchImpl = fetch,
  now = () => Date.now(),
}) {
  let config;
  try {
    config = providerConfig(env);
  } catch (error) {
    return {
      status: 'PENDING_VERIFY',
      reason: error.message,
      verified: [],
      pendingCount: 0,
    };
  }
  if (!config) {
    return {
      status: 'PENDING_VERIFY',
      reason:
        'Provider URL, API key, and SRON-approved source ID are all required; no request was made.',
      verified: [],
      pendingCount: 0,
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetchImpl(config.url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      redirect: 'manual',
      signal: controller.signal,
    });
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel();
      throw new Error('AIS provider redirects are not followed');
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`AIS provider returned HTTP ${response.status}`);
    }
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.toLowerCase().includes('application/json')) {
      await response.body?.cancel();
      throw new Error('AIS provider response is not JSON');
    }
    const body = await readCappedBody(response, MAX_RESPONSE_BYTES);
    let payload;
    try {
      payload = JSON.parse(body);
    } catch {
      throw new Error('AIS provider returned malformed JSON');
    }
    const reconciled = reconcileAisPayload(payload, {
      master,
      approvedSourceId: config.approvedSourceId,
      now: now(),
    });
    return {
      status: 'PENDING_VERIFY',
      reason:
        'Sandbox observations are not operational output; SRON must review and approve promotion.',
      verified: reconciled.verified,
      pendingCount: reconciled.pendingCount,
    };
  } catch (error) {
    return {
      status: 'PENDING_VERIFY',
      reason:
        error?.name === 'AbortError'
          ? 'AIS provider request timed out.'
          : error?.message || 'AIS provider request failed.',
      verified: [],
      pendingCount: 0,
    };
  } finally {
    clearTimeout(timeout);
  }
}
