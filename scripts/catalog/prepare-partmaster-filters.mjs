import fs from 'node:fs';
import path from 'node:path';
import { digest, groupBy, normalizeSource, unique } from './partmaster-filter-source.mjs';
import { buildApplicationIndex, buildProductIndex, enrichApplications, fitmentReadiness, mapProduct, matchVehicle } from './partmaster-filter-matching.mjs';
import { coverageReport } from './partmaster-filter-coverage.mjs';
import { buildImportPackage } from './partmaster-filter-package.mjs';

export const POLICY = 'PARTMASTER_EXACT_ENGINE_CHASSIS_SOURCE_YEAR_V1_20261030';
const referenceKey = row => [row.product_type, row.reference_scheme, row.normalized_value].join('|');
const sourceVehicleKey = row => [row.make, row.model, row.model_year, row.chassis.join('/'), row.engine_code, row.body].join('|');

export function csv(rows, columns = Object.keys(rows[0] ?? {})) {
  const cell = value => `"${String(value === null || value === undefined ? '' : typeof value === 'object' ? JSON.stringify(value) : value).replaceAll('"', '""')}"`;
  return '\uFEFF' + [columns.map(cell).join(','), ...rows.map(row => columns.map(key => cell(row[key])).join(','))].join('\r\n') + '\r\n';
}

function prepareMappings(rows, data) {
  const apps = enrichApplications(data);
  const appIndex = buildApplicationIndex(apps);
  const productIndex = buildProductIndex(data);
  const vehicleCache = new Map();
  const mappings = rows.map(source => {
    const key = [sourceVehicleKey(source), source.drive, source.source_unverified, source.raw_item_ambiguous, source.partmaster_vehicle_id].join('|');
    if (!vehicleCache.has(key)) vehicleCache.set(key, matchVehicle(source, appIndex));
    return { source, vehicle: vehicleCache.get(key), product: mapProduct(source, productIndex) };
  });
  return { apps, mappings };
}

function referencePlan(rows, data) {
  const existing = new Map(data.references.map(row => [referenceKey(row), row]));
  return [...groupBy(rows.filter(row => row.product_type !== 'accessory'), referenceKey)].map(([key, evidence]) => {
    const source = evidence[0];
    const previous = existing.get(key);
    return { key, existing_id: previous?.id ?? null, product_type: source.product_type,
      reference_scheme: source.reference_scheme, reference_value: source.reference_value,
      normalized_value: source.normalized_value, reference_brand: source.reference_brand,
      source_rows: evidence.length, source_row_ids: evidence.map(row => row.source_row_id),
      registry_action: previous ? 'existing' : 'new_reference', lifecycle_status: previous?.lifecycle_status ?? 'unknown' };
  });
}

function mappingRows(mappings) {
  return mappings.flatMap(({ source, vehicle, product }) => vehicle.matches.map(app => {
    const issues = fitmentReadiness(source, app);
    if (source.product_type === 'accessory') issues.push('accessory_not_filter_fitment');
    return { source_row_id: source.source_row_id, application_id: app.application_id,
      catalog_make: app.make, catalog_model: app.model, catalog_series: app.series, catalog_engine: app.engine,
      catalog_body: app.body_style, catalog_drive: app.drive, application_years: app.years,
      model_year: source.model_year, product_type: source.product_type,
      reference_key: referenceKey(source), reference_scheme: source.reference_scheme, normalized_value: source.normalized_value,
      match_rule: vehicle.reason, fitment_status: issues.length ? 'review' : 'safe_candidate',
      blockers: issues, product_status: product.status, nexauto_skus: product.products.map(row => row.sku),
      source_file: source.source_file, source_sheet: source.source_sheet, source_row: source.source_row };
  }));
}

function reviewCases(mappings) {
  const cases = [];
  for (const { source, vehicle, product } of mappings) {
    const base = { source_row_id: source.source_row_id, make: source.make, model: source.model,
      model_year: source.model_year, engine_code: source.engine_code, chassis: source.chassis,
      product_type: source.product_type, reference: source.normalized_value };
    if (vehicle.status === 'review') cases.push({ ...base, queue: 'vehicle_mapping', reason: vehicle.reason,
      candidates: vehicle.candidates.map(row => ({ application_id: row.app.application_id, model: row.app.model, series: row.app.series, engine: row.app.engine, body: row.app.body_style, issues: row.issues })) });
    if (source.product_type === 'accessory') cases.push({ ...base, queue: 'source_category_correction', reason: 'accessory_found_in_filter_sheet' });
    if (['product_missing', 'multi_candidate', 'dimension_review'].includes(product.status)) cases.push({ ...base,
      queue: product.status === 'product_missing' ? 'product_missing' : 'multi_candidate', reason: product.reason,
      candidate_skus: product.products.map(row => row.sku) });
  }
  return cases;
}

function safePlans(mappedRows, mappings, data) {
  const sourceById = new Map(mappings.map(row => [row.source.source_row_id, row]));
  const safeReferences = mappedRows.filter(row => row.fitment_status === 'safe_candidate');
  const products = [];
  for (const row of safeReferences) {
    const mapping = sourceById.get(row.source_row_id);
    if (mapping.product.status !== 'mapped') continue;
    const product = mapping.product.products[0];
    const previous = data.fitments.find(fit => fit.application_id === row.application_id && fit.product_variant_id === product.id && fit.position === 'engine');
    if (previous?.fitment_status === 'rejected') continue;
    products.push({ ...row, product_variant_id: product.id, sku: product.sku,
      position: 'engine', existing_status: previous?.fitment_status ?? null });
  }
  return { safeReferences, safeProducts: products };
}

export function preparePartmaster(sourceRows, raw, data, identityReplay = []) {
  const normalized = normalizeSource(sourceRows, raw, identityReplay);
  const rows = normalized.filter(row => row.source_kind !== '07');
  const { apps, mappings } = prepareMappings(rows, data);
  const mappedRows = mappingRows(mappings);
  const safe = safePlans(mappedRows, mappings, data);
  const reviews = reviewCases(mappings);
  const references = referencePlan(rows, data);
  return { policy: POLICY, snapshot_at: data.completed_at, snapshot_hash: digest(data),
    rows, otherMaintenance: normalized.filter(row => row.source_kind === '07'), references, mappings,
    mappedRows, reviews, ...safe, coverage: coverageReport(apps, data, safe.safeReferences, safe.safeProducts) };
}

function productRows(plan) {
  return [...groupBy(plan.mappings, row => [referenceKey(row.source), row.source.source_dimensions, row.product.status, row.product.reason].join('|'))]
    .map(([, rows]) => ({ product_type: rows[0].source.product_type, reference_scheme: rows[0].source.reference_scheme,
      reference: rows[0].source.normalized_value, reference_brand: rows[0].source.reference_brand,
      title: rows[0].source.title, dimensions: rows[0].source.source_dimensions,
      mapping_status: rows[0].product.status, reason: rows[0].product.reason,
      nexauto_skus: rows[0].product.products.map(row => row.sku), source_rows: rows.length,
      source_row_ids: rows.map(row => row.source.source_row_id) }));
}

function vehicleRows(plan) {
  return [...groupBy(plan.mappings, row => sourceVehicleKey(row.source))].map(([, rows]) => {
    const { source, vehicle } = rows[0];
    return { make: source.make, model: source.model, model_year: source.model_year,
      chassis: source.chassis, engine_code: source.engine_code, body: source.body, source_rows: rows.length,
      mapping_status: vehicle.status, reason: vehicle.reason, application_ids: vehicle.matches.map(row => row.application_id),
      catalog_models: unique(vehicle.matches.map(row => row.model)), identity_changes: source.identity_changes,
      source_row_id: source.source_row_id, partmaster_vehicle_id: source.partmaster_vehicle_id };
  });
}

function enrichedSourceRows(plan, data) {
  const makeIds = new Map(data.makes.map(row => [row.name, row.make_id]));
  return plan.mappings.map(({ source, vehicle, product }) => ({ ...source,
    nexauto_make_id: makeIds.get(source.make) ?? '', vehicle_mapping_status: vehicle.status,
    vehicle_mapping_reason: vehicle.reason,
    application_ids: vehicle.matches.map(row => row.application_id),
    model_ids: unique(vehicle.matches.map(row => row.model_id)), series_ids: unique(vehicle.matches.map(row => row.series_id)),
    powertrain_ids: unique(vehicle.matches.map(row => row.powertrain_id)),
    product_mapping_status: product.status, product_mapping_reason: product.reason,
    nexauto_skus: product.products.map(row => row.sku), product_variant_ids: product.products.map(row => row.id),
    source_year_scope_only: true, fitment_status: 'review' }));
}

function summary(plan, sourceSummary) {
  const count = (rows, key) => Object.fromEntries([...groupBy(rows, row => row[key])].map(([value, grouped]) => [value, grouped.length]));
  const vehicles = vehicleRows(plan);
  return { policy: plan.policy, applied: false, source: sourceSummary, snapshot_at: plan.snapshot_at,
    filter_sheet_rows: plan.rows.length, filter_rows: plan.rows.filter(row => row.product_type !== 'accessory').length,
    accessory_rows: plan.rows.filter(row => row.product_type === 'accessory').length, references: plan.references.length,
    source_vehicle_configurations: vehicles.length, mapped_source_vehicle_configurations: vehicles.filter(row => row.mapping_status === 'mapped_source_year').length,
    mapped_source_rows: plan.mappings.filter(row => row.vehicle.status === 'mapped_source_year').length,
    application_reference_evidence_rows: plan.mappedRows.length,
    safe_reference_candidates: plan.safeReferences.length, safe_product_candidates: plan.safeProducts.length,
    row_counts_by_type: count(plan.rows, 'product_type'), product_mapping_row_counts: count(plan.mappings.map(row => row.product), 'status'),
    vehicle_mapping_counts: count(vehicles, 'mapping_status'), review_queue_counts: count(plan.reviews, 'queue'),
    corrected_source_rows: plan.rows.filter(row => row.identity_changes.length).length,
    corrected_source_vehicles: vehicles.filter(row => row.identity_changes.length).length };
}

function writeOutputs(output, plan, sourceSummary, data, manifest, originals) {
  const writeJson = (name, value) => fs.writeFileSync(path.join(output, name), JSON.stringify(value, null, 2));
  const writeCsv = (name, rows) => fs.writeFileSync(path.join(output, name), csv(rows));
  writeJson('summary.json', summary(plan, sourceSummary));
  writeJson('normalized-filter-rows.json', plan.rows);
  writeJson('coverage.json', plan.coverage);
  writeJson('review-queue.json', plan.reviews);
  writeJson('safe-reference-candidates.json', plan.safeReferences);
  writeJson('safe-product-candidates.json', plan.safeProducts);
  writeJson('application-reference-evidence.json', plan.mappedRows);
  writeJson('product-mapping.json', productRows(plan));
  writeJson('vehicle-mapping.json', vehicleRows(plan));
  writeJson('references.json', plan.references);
  writeJson('nexauto-import-review.json', buildImportPackage(plan, data, manifest, originals));
  writeJson('nexauto-filter-mapping.json', enrichedSourceRows(plan, data));
  writeCsv('nexauto-filter-mapping.csv', enrichedSourceRows(plan, data));
  writeCsv('normalized-filters.csv', plan.rows);
  writeCsv('other-maintenance.csv', plan.otherMaintenance);
  writeCsv('vehicle-mapping.csv', vehicleRows(plan));
  writeCsv('product-mapping.csv', productRows(plan));
  writeCsv('references.csv', plan.references);
  writeCsv('application-reference-evidence.csv', plan.mappedRows);
  writeCsv('review-queue.csv', plan.reviews);
  writeCsv('source-corrections.csv', plan.rows.filter(row => row.identity_changes.length || row.product_type === 'accessory'));
  writeJson('source-audit.json', { source_sha256: sourceSummary.archive_sha256, snapshot_hash: plan.snapshot_hash,
    policy: plan.policy, applied: false, current_coverage_unchanged: true,
    rules: ['Exact engine code is mandatory', 'No same-chassis cross-engine propagation',
      'Selected query identity replaces fleet sample metadata only with traceable raw evidence',
      'Source model year is not an all-years fitment', 'Supplier alternatives do not establish cross-reference equivalence',
      'Any dimension difference remains review; no dimensional tolerance was assumed',
      'Only oil filters can link to existing NOF products; other product lines remain independent'] });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const output = path.resolve(process.argv[2] ?? 'outputs/partmaster-filters-20261030');
  const read = name => JSON.parse(fs.readFileSync(path.join(output, name), 'utf8'));
  const replayFile = path.join(output, 'identity-replay.json');
  const replay = fs.existsSync(replayFile) ? read('identity-replay.json') : [];
  const data = read('catalog-snapshot.json');
  const originals = read('source-rows.json');
  const plan = preparePartmaster(originals, read('source-raw.json'), data, replay);
  writeOutputs(output, plan, read('source-summary.json'), data, read('source-manifest.json'), originals);
  console.log(JSON.stringify(summary(plan, read('source-summary.json')), null, 2));
}
