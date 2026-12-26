const provider = document.querySelector('#provider');
const reason = document.querySelector('#reason');
const masterCount = document.querySelector('#master-count');
const verifiedCount = document.querySelector('#verified-count');
const pendingCount = document.querySelector('#pending-count');
const records = document.querySelector('#records');

function cell(value) {
  const element = document.createElement('td');
  element.textContent = String(value);
  return element;
}

function render(snapshot) {
  provider.textContent = snapshot.providerStatus || 'PENDING_VERIFY';
  reason.textContent = snapshot.reason || 'No provider status available.';
  masterCount.textContent = String(snapshot.masterRecordCount ?? 0);
  verifiedCount.textContent = String(snapshot.verifiedCount ?? 0);
  pendingCount.textContent = String(snapshot.pendingCount ?? 0);
  records.replaceChildren();

  if (!Array.isArray(snapshot.records) || snapshot.records.length === 0) {
    const row = document.createElement('tr');
    const empty = cell('No verified positions loaded.');
    empty.colSpan = 5;
    empty.className = 'muted';
    row.append(empty);
    records.append(row);
    return;
  }

  for (const record of snapshot.records) {
    if (
      record.evidence_class !== 'VERIFIED' ||
      record.verification_status !== 'CONFIRMED'
    ) {
      continue;
    }
    const row = document.createElement('tr');
    row.append(
      cell(record.imo),
      cell(record.name),
      cell(`${record.latitude}, ${record.longitude}`),
      cell(record.observed_at),
      cell(`${record.evidence_class} / ${record.verification_status}`),
    );
    records.append(row);
  }
}

try {
  const response = await fetch('/api/dashboard', {
    cache: 'no-store',
    credentials: 'same-origin',
  });
  if (!response.ok) throw new Error(`Sandbox status returned HTTP ${response.status}`);
  render(await response.json());
} catch {
  render({
    providerStatus: 'PENDING_VERIFY',
    reason: 'Sandbox status is unavailable; no positions are shown.',
    masterRecordCount: 0,
    verifiedCount: 0,
    pendingCount: 0,
    records: [],
  });
}
