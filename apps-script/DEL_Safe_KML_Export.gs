/**
 * SRON/HUB PALU staging-only KML export.
 *
 * This script never reads or writes an original source workbook.
 * It uses PropertiesService IDs for a new ZONE B staging sheet and ZONE C export
 * folder. Only VERIFIED + CONFIRMED, timestamped, WGS84 evidence is exported.
 */
const DEL_STAGE_CONFIG = {
  ZONE_B_STAGING_SHEET_PROPERTY: 'DEL_ZONE_B_STAGING_SHEET_ID',
  ZONE_C_EXPORT_FOLDER_PROPERTY: 'DEL_ZONE_C_EXPORT_FOLDER_ID',
  GPS_SHEET: 'GPS_EVIDENCE_STORE',
  AUDIT_SHEET: 'Audit Log',
  HOLD_SC: ['SC80', 'SC84'],
};

function delExportVerifiedKml() {
  const stagingId = PropertiesService.getScriptProperties().getProperty(
    DEL_STAGE_CONFIG.ZONE_B_STAGING_SHEET_PROPERTY,
  );
  const folderId = PropertiesService.getScriptProperties().getProperty(
    DEL_STAGE_CONFIG.ZONE_C_EXPORT_FOLDER_PROPERTY,
  );
  if (!stagingId || !folderId) {
    throw new Error(
      'Set ZONE B staging sheet and ZONE C folder properties first.',
    );
  }

  const ss = SpreadsheetApp.openById(stagingId);
  const gpsSheet = ss.getSheetByName(DEL_STAGE_CONFIG.GPS_SHEET);
  if (!gpsSheet) throw new Error('Missing GPS_EVIDENCE_STORE staging sheet.');

  const values = gpsSheet.getDataRange().getDisplayValues();
  if (values.length < 2) {
    delAppendAudit_(ss, 'KML_EXPORT', 'NONE', 'No GPS evidence rows.');
    return '';
  }

  const headers = values.shift();
  const index = {};
  headers.forEach((header, column) => {
    index[String(header).trim()] = column;
  });
  const required = [
    'record_uid',
    'source_id',
    'source_ref',
    'observed_at_wita',
    'evidence_class',
    'verification_status',
    'lat',
    'lon',
    'sc_no',
  ];
  required.forEach((field) => {
    if (index[field] === undefined)
      throw new Error('Missing GPS column: ' + field);
  });

  const placemarks = [];
  values.forEach((row) => {
    const scNo = String(row[index.sc_no] || '').trim();
    const evidence = String(row[index.evidence_class] || '').trim();
    const status = String(row[index.verification_status] || '').trim();
    const latText = String(row[index.lat] || '').trim();
    const lonText = String(row[index.lon] || '').trim();
    if (!latText || !lonText) return;
    const lat = Number(latText);
    const lon = Number(lonText);
    const observedAt = String(row[index.observed_at_wita] || '').trim();
    const sourceId = String(row[index.source_id] || '').trim();
    const sourceRef = String(row[index.source_ref] || '').trim();

    if (DEL_STAGE_CONFIG.HOLD_SC.includes(scNo)) return;
    if (evidence !== 'VERIFIED' || status !== 'CONFIRMED') return;
    if (!sourceId || !sourceRef) return;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return;
    if (!delValidWitaTimestamp_(observedAt)) return;

    const recordUid = String(row[index.record_uid] || '').trim();
    if (!recordUid) return;
    placemarks.push(
      '  <Placemark><name>' +
        delXml_(recordUid) +
        '</name><description>' +
        delXml_(
          'source_id=' +
            sourceId +
            '; source_ref=' +
            sourceRef +
            '; observed_at_wita=' +
            observedAt,
        ) +
        '</description><Point><coordinates>' +
        lon +
        ',' +
        lat +
        ',0</coordinates></Point></Placemark>',
    );
  });

  const kml =
    '<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>DEL ZONE C reviewed output</name>' +
    placemarks.join('') +
    '</Document></kml>';
  const folder = DriveApp.getFolderById(folderId);
  const fileName =
    'DEL_ZONE_C_REVIEWED_' +
    Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyyMMdd_HHmmss') +
    '.kml';
  const file = folder.createFile(fileName, kml, MimeType.KML);
  delAppendAudit_(
    ss,
    'KML_EXPORT',
    file.getId(),
    'Exported ' + placemarks.length + ' reviewed GPS evidence records.',
  );
  return file.getUrl();
}

function delAppendAudit_(ss, action, entityId, details) {
  let sheet = ss.getSheetByName(DEL_STAGE_CONFIG.AUDIT_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(DEL_STAGE_CONFIG.AUDIT_SHEET);
    sheet.appendRow([
      'timestamp_utc',
      'actor',
      'action',
      'entity_id',
      'details',
    ]);
  }
  delProtectAuditSheet_(sheet);
  sheet.appendRow([
    new Date().toISOString(),
    Session.getEffectiveUser().getEmail(),
    action,
    entityId,
    details,
  ]);
}

function delXml_(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function delProtectAuditSheet_(sheet) {
  const protection = sheet
    .protect()
    .setDescription('DEL staging audit log: append-only');
  protection.setWarningOnly(false);
  const ownerEmail = Session.getEffectiveUser().getEmail();
  if (ownerEmail) protection.addEditor(ownerEmail);
}

function delValidWitaTimestamp_(value) {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?\+08:00$/.exec(
      value,
    );
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    return false;
  }
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day <= daysInMonth;
}
