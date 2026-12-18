import { bodyType, chassisTokens, compact, digest, engineCode } from './partmaster-filter-source.mjs';

export function workbookBody(make, model, value) {
  const expanded = String(value ?? '').replace(/\bLiftb\b/gi, 'Liftback').replace(/\bC-C\b/gi, 'Cab Chassis');
  const body = bodyType(expanded);
  return make === 'NISSAN' && compact(model) === 'XTRAIL' && body === 'wagon' ? 'suv' : body;
}

function specification(grade) {
  const thread = String(grade ?? '').match(/^(\d+\/\d+)\s*-\s*(\d+)\s*-\s*UNF(?:-\d[AB])?$/i);
  return thread ? { dimensions: `TH:${thread[1]}x${thread[2]}UNF`, condition: '', thread_class_original: grade }
    : { dimensions: '', condition: grade ?? '', thread_class_original: '' };
}

function alignmentIssues(row, vehicle) {
  if (!vehicle) return ['missing_vehicle_directory_row'];
  const fields = ['品牌', '车型', '年份', '系列', '排量(cc)', '发动机说明', '车身说明'];
  return fields.filter(field => String(row[field] ?? '') !== String(vehicle[field] ?? '')).map(field => `directory_detail_mismatch:${field}`);
}

function normalizeRow(record, book, vehicles) {
  const value = record.values;
  const vehicle = vehicles.get(String(value['对应总目录行ID']));
  const issues = alignmentIssues(value, vehicle);
  const title = String(value['产品说明'] ?? '');
  const grade = specification(value['等级']);
  const make = String(value['品牌']).toUpperCase();
  const model = String(value['车型']);
  const description = String(value['车身说明'] ?? '');
  const type = value['产品类别'] === 'Oil Filter' ? 'oil_filter' : 'air_filter';
  const codes = String(vehicle?.[type === 'oil_filter' ? '机油滤芯号' : '空气滤芯号'] ?? '').split(/\s*\/\s*/).map(compact);
  if (!codes.includes(compact(value['件号']))) issues.push('reference_missing_from_vehicle_directory');
  return { source_row_id: `rv01_${digest([book.manifest.sha256, record.sheet, record.row]).slice(0, 20)}`,
    source_file: record.file, source_sheet: record.sheet, source_row: record.row, batch_date: '2026-10-30',
    source_file_hash: book.manifest.sha256, source_code: book.manifest.source_code,
    make, model, model_year: Number(value['年份']), sample_year_original: Number(value['年份']),
    chassis: chassisTokens(value['系列']), chassis_original: String(value['系列'] ?? ''),
    engine: String(value['发动机说明'] ?? ''), engine_code: engineCode(value['发动机说明']), displacement_cc: Number(value['排量(cc)']) || 0,
    body: workbookBody(make, model, description), body_original: description, body_evidence: 'workbook_detail',
    body_normalization_rule: make === 'NISSAN' && compact(model) === 'XTRAIL' ? 'xtrail_wagon_label_normalized_to_suv' : 'explicit_body_label',
    drive: /\b(?:4WD|4X4|AWD)\b/i.test(description) ? 'awd' : /\bFWD\b/i.test(description) ? 'fwd' : /\bRWD\b/i.test(description) ? 'rwd' : '',
    source_configuration_key: digest([make, model, value['系列'], value['发动机说明'], description]).slice(0, 20),
    catalogue_row_id: value['对应总目录行ID'], production_from: '', production_to: '', partmaster_vehicle_id: '',
    product_type: type, source_kind: 'ryco_vehicle_workbook_v01', reference_scheme: 'ryco', reference_brand: 'Ryco',
    reference_value: String(value['件号']), normalized_value: compact(value['件号']), title,
    fitment_condition: grade.condition, source_condition: value['等级'] ?? '', source_dimensions: grade.dimensions,
    thread_class_original: grade.thread_class_original, source_unverified: issues.length > 0,
    source_alignment_issues: issues, raw_item_ambiguous: false, raw_file: record.file, raw_record: record.row,
    identity_changes: [], vehicle_description: description };
}

export function normalizeRycoV01Workbooks(books) {
  return books.flatMap(book => {
    const vehicles = new Map(book.vehicles.map(row => [String(row.values['行ID']), row.values]));
    return book.rows.filter(row => ['Oil Filter', 'Air Filter'].includes(row.values['产品类别']))
      .map(row => normalizeRow(row, book, vehicles));
  });
}

export function normalizeRycoV01Vehicles(books) {
  return books.flatMap(book => book.vehicles.map(record => {
    const value = record.values;
    const description = String(value['车身说明'] ?? '');
    return { source_row_id: `rv01_vehicle_${digest([book.manifest.sha256, record.sheet, record.row]).slice(0, 20)}`,
      source_file: record.file, source_file_hash: book.manifest.sha256, source_sheet: record.sheet, source_row: record.row,
      source_code: book.manifest.source_code, record_kind: 'vehicle_identity', make: String(value['品牌']).toUpperCase(),
      model: String(value['车型']), model_year: Number(value['年份']), chassis: chassisTokens(value['系列']),
      chassis_original: String(value['系列'] ?? ''), displacement_cc: Number(value['排量(cc)']) || 0,
      engine: String(value['发动机说明'] ?? ''), engine_code: engineCode(value['发动机说明']),
      body: workbookBody(value['品牌'], value['车型'], description), body_original: description,
      vehicle_description: description, catalogue_row_id: value['行ID'], raw_values: value };
  }));
}
