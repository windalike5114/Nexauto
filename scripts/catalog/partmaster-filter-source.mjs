import crypto from 'node:crypto';

export const compact = value => String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const unique = values => [...new Set(values)];
export const digest = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const FILTER_TYPES = { '01': 'oil_filter', '02': 'air_filter', '03': 'cabin_filter', '04': 'fuel_filter', '05': 'transmission_filter', '06': 'filter_service_kit', '07': 'other_maintenance' };

export function groupBy(rows, keyOf) {
  const result = new Map();
  for (const row of rows) {
    const key = keyOf(row);
    if (!result.has(key)) result.set(key, []);
    result.get(key).push(row);
  }
  return result;
}

export function canonicalMake(value) {
  const aliases = { MERCEDES: 'MERCEDES-BENZ', MERCEDESBENZ: 'MERCEDES-BENZ', LANDROVER: 'LAND ROVER', GWM: 'GREAT WALL' };
  const english = String(value ?? '').match(/[A-Z][A-Z -]*$/)?.[0] ?? value;
  return aliases[compact(english)] ?? String(english).toUpperCase();
}

export function engineCode(value) {
  const text = String(value ?? '');
  const candidate = text.match(/\b(?:PET|DIE)\s+([A-Z0-9.-]+)/i)?.[1]
    ?? text.match(/^\d+(?:\.\d+)?L[,\s]+([A-Z][A-Z0-9.-]*)/i)?.[1] ?? '';
  return /^(PETROL|DIESEL|HYBRID|ELECTRIC|TURBO|DOHC|SOHC)$/i.test(candidate) ? '' : compact(candidate);
}

export function bodyType(value) {
  if (/cab.?chassis|platform/i.test(value)) return 'chassis';
  if (/pickup|utility|\bute\b/i.test(value)) return 'pickup';
  if (/hatch|liftback/i.test(value)) return 'hatch';
  if (/sedan|saloon/i.test(value)) return 'sedan';
  if (/convert|cabrio/i.test(value)) return 'convertible';
  if (/coupe|coupé/i.test(value)) return 'coupe';
  if (/suv|off.?road/i.test(value)) return 'suv';
  if (/wagon|estate/i.test(value)) return 'wagon';
  if (/van|bus|mpv/i.test(value)) return 'van';
  return '';
}

export function chassisTokens(value) {
  return unique(String(value ?? '').split(/\s+-\s*|\s{2,}|[,;/]+/)
    .map(compact).filter(token => token && token !== 'ALL'));
}

export function longIdentity(value) {
  const dates = String(value ?? '').match(/\b((?:\d{2}\/)?\d{4})\s*~\s*((?:\d{2}\/)?\d{4})?/);
  if (!dates) return null;
  const previous = value.slice(0, dates.index).trim().split(/\s+/).reverse();
  const chassis = [];
  for (const token of previous) {
    if (!/[A-Z]/.test(token) || !/^[A-Z0-9./-]{1,16}$/.test(token)
      || /^(AUTO|MANUAL|CVT|DCT|AMT|AT|MT|FWD|RWD|AWD|PETROL|DIESEL)$/.test(token)) break;
    chassis.push(compact(token));
    if (chassis.length === 2) break;
  }
  return { chassis, body: bodyType(value.slice(dates.index + dates[0].length)),
    production_from: dates[1], production_to: dates[2] ?? '',
    transmission: /auto or manual/i.test(value) ? 'either' : /auto/i.test(value) ? 'auto' : /manual/i.test(value) ? 'manual' : '' };
}

export function rawVehicleIndex(raw, sourceRows) {
  const chinese = new Map(sourceRows.map(row => [String(row.values['品牌']), canonicalMake(row.brand_key)]));
  const rows = raw.map(row => ({ ...row, make: chinese.get(row.vehicle.brand) ?? chinese.get(row.document_brand)
    ?? canonicalMake(row.vehicle.brand_en ?? row.document_brand) }));
  return groupBy(rows, row => [row.make, compact(row.vehicle.model), engineCode(row.vehicle.engine)].join('|'));
}

function rawProof(row, index) {
  const key = [canonicalMake(row.brand_key), compact(row.values['车型']), engineCode(row.values['发动机'])].join('|');
  const candidates = (index.get(key) ?? []).filter(raw => raw.items.some(item => compact(item.Partno) === compact(row.values['件号'])));
  return candidates.sort((left, right) => Number(Boolean(right.vehicle.long)) - Number(Boolean(left.vehicle.long))
    || left.file.localeCompare(right.file))[0] ?? null;
}

function itemProof(row, raw) {
  const items = (raw?.items ?? []).filter(item => compact(item.Partno) === compact(row.values['件号']) && String(item.Partid) !== '0');
  const signatures = unique(items.map(item => JSON.stringify([item.ManufacturerCode, item.Footnote, item.LongFootnote, item.Description2, item.Unverified])));
  return { item: items[0] ?? {}, ambiguous: signatures.length > 1, occurrences: items.map(item => item.item_number) };
}

export function classifyFilter(kind, title, rawCategory = '') {
  const text = `${title} ${rawCategory}`;
  if (/remov|\btool\b|pliers|\bcup\b|wrench/i.test(text)) return 'accessory';
  if (/gasket|seal|housing|\bcap\b/i.test(title) && !/filter/i.test(title)) return 'accessory';
  if (kind === '07') return 'other_maintenance';
  if (/water.*separ|fuel.*water/i.test(text)) return 'fuel_water_separator_filter';
  return FILTER_TYPES[kind];
}

function referenceIdentity(item, title, reference) {
  if (/RYCO/i.test(`${item.Brand} ${item.ManufacturerCode} ${title}`)) return { brand: 'Ryco', scheme: 'ryco' };
  const brand = item.ManufacturerCode || item.Brand || (/^PM[OACF]/i.test(reference) ? 'OEPLUS' : 'unknown');
  return { brand, scheme: `partmaster_${compact(brand).toLowerCase()}` };
}

function normalizedVehicle(row, raw, replayRecord) {
  const values = row.values;
  const replayDetail = replayRecord?.status === 'unique_exact_engine_replay' ? replayRecord.exact[0] : null;
  const description = raw?.vehicle.long || replayDetail?.VehicleLongDescription || '';
  const selected = longIdentity(description);
  const originalYear = Number(String(values['年份']).match(/\d{4}/)?.[0]) || null;
  const selectedYear = Number(raw?.vehicle.pick_year ?? raw?.vehicle.year) || originalYear;
  const originalChassis = chassisTokens(values['系列']);
  const replayChassis = replayDetail?.SeriesChassis ? chassisTokens(replayDetail.SeriesChassis) : [];
  const actualChassis = replayChassis.length ? replayChassis : selected?.chassis.length ? selected.chassis : originalChassis;
  const identityChanges = [];
  if (selectedYear !== originalYear) identityChanges.push('selected_vehicle_year_replaces_fleet_sample_year');
  if ((replayChassis.length || selected?.chassis.length) && !actualChassis.some(code => originalChassis.includes(code))) identityChanges.push('query_description_chassis_replaces_selector_chassis');
  if (selected?.body && selected.body !== bodyType(values['车身配置'])) identityChanges.push('query_description_body_differs_from_fleet_body');
  return { make: canonicalMake(row.brand_key), model: String(values['车型']), sample_year_original: originalYear,
    model_year: selectedYear, chassis_original: String(values['系列'] ?? ''), chassis: actualChassis,
    engine: String(values['发动机'] ?? ''), engine_code: engineCode(values['发动机']),
    displacement_cc: Math.round(Number(String(values['发动机']).match(/^([\d.]+)L/i)?.[1] ?? 0) * 1000),
    body_original: String(values['车身配置'] ?? ''), body: selected?.body || bodyType(values['车身配置']),
    body_evidence: selected?.body ? 'query_description' : 'fleet_body',
    partmaster_vehicle_id: String(raw?.vehicle.vehicleId ?? raw?.vehicle.station_id ?? ''),
    vehicle_description: description, identity_changes: identityChanges,
    production_from: selected?.production_from ?? '', production_to: selected?.production_to ?? '',
    transmission: selected?.transmission ?? '', source_kind: row.kind,
    identity_origin: raw?.vehicle.long ? 'archived_query' : replayDetail ? 'live_replay_saved_selector' : 'source_workbook',
    replay_vehicle_id: replayDetail?.VehicleId ?? '', replay_fetched_at: replayRecord?.fetched_at ?? '',
    selected_details: replayDetail?.Details ?? '',
    drive: /\b(4WD|4X4|AWD)\b/i.test(replayDetail?.Details ?? '') ? 'awd'
      : /\bFWD\b/i.test(replayDetail?.Details ?? '') ? 'fwd' : /\bRWD\b/i.test(replayDetail?.Details ?? '') ? 'rwd' : '' };
}

function normalizedPart(row, raw) {
  const values = row.values;
  const proof = itemProof(row, raw);
  const reference = compact(values['件号']);
  const identity = referenceIdentity(proof.item, values['滤芯标题'], reference);
  return { product_type: classifyFilter(row.kind, values['滤芯标题'], proof.item.PartDescription),
    source_category: values['滤芯类别'], reference_value: String(values['件号']), normalized_value: reference,
    reference_brand: identity.brand, reference_scheme: identity.scheme, title: String(values['滤芯标题'] ?? ''),
    partmaster_sku: String(proof.item.SKU ?? ''), partmaster_part_id: String(proof.item.Partid ?? ''),
    source_condition: unique([proof.item.Footnote, proof.item.LongFootnote].filter(Boolean)).join('; '),
    fitment_condition: unique([proof.item.Footnote, proof.item.LongFootnote]
      .filter(value => value && !/^(OE\+|QH|SynTec - (Performance Oil Filter|High Efficiency Filter))$/i.test(value))).join('; '),
    source_dimensions: String(proof.item.Description2 ?? ''), source_unverified: proof.item.Unverified === '1',
    raw_file: raw?.file ?? '', raw_record: raw?.record ?? null, raw_items: proof.occurrences,
    raw_item_ambiguous: proof.ambiguous };
}

function normalizeSourceRow(row, index, replay) {
  const values = row.values;
  const raw = rawProof(row, index);
  const key = [canonicalMake(row.brand_key), compact(values['车型']), Number(values['年份']),
    String(values['系列'] ?? ''), String(values['发动机'] ?? '')].join('|');
  return { source_row_id: `pm_${digest([row.file, row.sheet, row.row]).slice(0, 20)}`,
    source_file: row.file, source_sheet: row.sheet, source_row: row.row, batch_date: row.batch_date,
    ...normalizedVehicle(row, raw, replay.get(key)), ...normalizedPart(row, raw) };
}

export function normalizeSource(rows, raw, identityReplay = []) {
  const index = rawVehicleIndex(raw, rows);
  const replay = new Map(identityReplay.map(row => [row.key, row]));
  return rows.map(row => normalizeSourceRow(row, index, replay));
}

export function normalizeArchivedRawFilters(raw, originalRows) {
  const records = [...rawVehicleIndex(raw, originalRows).values()].flat();
  return records.flatMap(record => {
    let kind = null;
    return record.items.flatMap(item => {
      if (String(item.Partid) === '0') {
        const label = compact(item.SubCatDescription || item.Partno);
        kind = label === 'OILFILTER' ? '01' : label === 'AIRFILTER' ? '02' : null;
        return [];
      }
      if (!kind || !item.Partno || !record.make || !record.vehicle.engine) return [];
      const row = { file: record.file, sheet: 'archived_raw_oil_air', row: record.record * 10000 + item.item_number,
        brand_key: record.make, kind, batch_date: '2026-10-30', values: {
          '车型': record.vehicle.model, '年份': record.vehicle.pick_year ?? record.vehicle.year,
          '系列': record.vehicle.chassis, '发动机': record.vehicle.engine, '车身配置': record.vehicle.body,
          '件号': item.Partno, '滤芯标题': item.PartDescription || item.Description || '',
          '滤芯类别': kind === '01' ? '机油滤芯' : '空气滤芯' } };
      return [{ source_row_id: `pmraw_${digest([record.file, record.record, item.item_number]).slice(0, 20)}`,
        source_file: row.file, source_sheet: row.sheet, source_row: row.row, batch_date: row.batch_date,
        ...normalizedVehicle(row, record), ...normalizedPart(row, record), raw_values: row.values,
        identity_origin: record.vehicle.long ? 'archived_query' : 'archived_raw_query_selector' }];
    });
  });
}
