import { digest, groupBy, unique } from './partmaster-filter-source.mjs';

const SOURCE_CODE = 'PARTMASTER_USER_ARCHIVE_20261030';
const id = value => {
  const hex = digest([SOURCE_CODE, value]);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};

function sourceBatches(plan, manifest, sourceId) {
  const files = new Map(manifest.map(row => [row.file, row]));
  return [...groupBy(plan.rows, row => row.source_file)].map(([file, rows]) => ({
    id: id(file), data_source_id: sourceId, source_file: file, source_file_hash: files.get(file)?.sha256,
    sheet_name: rows[0].source_sheet, import_status: 'review', row_count: rows.length,
    accepted_count: rows.filter(row => row.product_type !== 'accessory').length,
    review_count: 0, rejected_count: 0, imported_by: 'scripts/catalog/prepare-partmaster-filters.mjs',
    metadata: { policy: plan.policy, source_snapshot_date: rows[0].batch_date, applied: false } }));
}

function referenceFitments(plan, referenceIds, sourceId) {
  return [...groupBy(plan.mappedRows.filter(row => row.product_type !== 'accessory'),
    row => `${row.application_id}|${row.reference_key}`)].map(([, rows]) => ({
    application_id: rows[0].application_id, part_reference_id: referenceIds.get(rows[0].reference_key),
    position: 'vehicle', data_source_id: sourceId, import_batch_id: id(rows[0].source_file),
    fitment_status: 'review', confidence: 'review',
    source_row_numbers: unique(rows.map(row => row.source_row)).sort((left, right) => left - right),
    match_reasons: unique(rows.map(row => row.match_rule)),
    metadata: { policy: plan.policy, source_code: SOURCE_CODE,
      source_model_years: unique(rows.map(row => row.model_year)), application_years: rows[0].application_years,
      publication_blockers: unique(rows.flatMap(row => row.blockers)),
      source_rows: rows.map(row => ({ id: row.source_row_id, file: row.source_file, sheet: row.source_sheet, row: row.source_row })),
      year_constraint_not_evaluated_by_storefront: true } }));
}

function requiredRegistrations(plan, data) {
  const names = { oil_filter: ['Oil filter', 'filter', 'filter_variant_specs'], air_filter: ['Air filter', 'air-filter', 'air_filter_variant_specs'],
    cabin_filter: ['Cabin filter', 'cabin-filter', 'cabin_filter_variant_specs'], fuel_filter: ['Fuel filter', 'fuel-filter', 'fuel_filter_variant_specs'],
    transmission_filter: ['Transmission filter', 'transmission-filter', 'transmission_filter_variant_specs'],
    filter_service_kit: ['Filter service kit', 'filter-service-kit', 'filter_service_kit_variant_specs'],
    fuel_water_separator_filter: ['Fuel water separator filter', 'fuel-water-separator-filter', 'fuel_water_separator_filter_variant_specs'] };
  const lines = unique(plan.references.map(row => row.product_type)).filter(type => !data.lines.some(line => line.code === type));
  const schemes = [...groupBy(plan.references, row => `${row.product_type}|${row.reference_scheme}`).values()]
    .map(rows => rows[0]).filter(row => !data.schemes.some(scheme => scheme.product_type === row.product_type && scheme.code === row.reference_scheme));
  return { product_lines: lines.map(type => ({ code: type, name: names[type][0], category_slug: names[type][1],
    specification_table: names[type][2], reference_layer_enabled: true, active: false,
    metadata: { reference_only: true, requires_product_line_design: true } })),
    reference_schemes: schemes.map(row => ({ product_type: row.product_type, code: row.reference_scheme,
      name: `${row.reference_brand} catalogue reference`, issuer: row.reference_brand, active: true, metadata: { source_code: SOURCE_CODE } })) };
}

export function buildImportPackage(plan, data, manifest, originalRows) {
  const sourceId = id('source');
  const original = new Map(originalRows.map(row => [`${row.file}|${row.sheet}|${row.row}`, row.values]));
  const referenceIds = new Map(plan.references.map(row => [row.key, row.existing_id ?? id(row.key)]));
  return { schema_version: 1, mode: 'review_only', applied: false, source_code: SOURCE_CODE,
    snapshot_at: plan.snapshot_at, snapshot_hash: plan.snapshot_hash,
    apply_requirements: ['Re-read current catalogue before applying', 'Back up every affected row',
      'Register missing product lines and schemes explicitly', 'Never replace published fitments with these review rows',
      'Do not publish until year, transmission, housing and other conditions are queryable or fully covered'],
    required_registrations: requiredRegistrations(plan, data),
    catalog_data_sources: [{ id: sourceId, code: SOURCE_CODE, name: 'User supplied Partmaster filter archive 2026-10-30',
      source_kind: 'product_catalogue', vehicle_identity_priority: 100, product_fitment_priority: 30,
      active: true, metadata: { policy: plan.policy, evidence_status: 'user_supplied_extraction' } }],
    catalog_import_batches: sourceBatches(plan, manifest, sourceId),
    catalog_source_records: plan.rows.map(row => ({ id: id(row.source_row_id), batch_id: id(row.source_file),
      sheet_name: row.source_sheet, row_number: row.source_row,
      raw_values: original.get(`${row.source_file}|${row.source_sheet}|${row.source_row}`) ?? {}, normalized_values: row,
      parse_status: row.product_type === 'accessory' ? 'skipped' : 'accepted',
      parse_notes: row.product_type === 'accessory' ? ['Accessory found in filter sheet; excluded from fitments'] : row.identity_changes,
      source_record_hash: digest(row) })),
    catalog_part_references: plan.references.filter(row => !row.existing_id).map(row => ({ id: referenceIds.get(row.key),
      product_type: row.product_type, reference_scheme: row.reference_scheme, reference_value: row.reference_value,
      normalized_value: row.normalized_value, lifecycle_status: 'unknown',
      metadata: { policy: plan.policy, source_code: SOURCE_CODE, source_row_ids: row.source_row_ids } })),
    vehicle_catalog_part_reference_fitments: referenceFitments(plan, referenceIds, sourceId),
    catalog_part_reference_products: [], vehicle_catalog_product_fitments: [] };
}
