import fs from 'node:fs';
import path from 'node:path';
import { digest, normalizeSource, normalizeArchivedRawFilters } from './partmaster-filter-source.mjs';
import { normalizeRycoV01Workbooks, normalizeRycoV01Vehicles } from './ryco-v01-source-adapter.mjs';
import { enrichGenerationSourceEvidence } from './partmaster-generation-source-evidence.mjs';
import { planAllModelGenerations } from './partmaster-generation-plan.mjs';
import { legacyEvidence, writeGenerationReport } from './prepare-partmaster-all-model-generations.mjs';
import { buildGenerationPublication, publicationId } from './partmaster-generation-publication.mjs';
import { writePublicationPackage } from './prepare-partmaster-generation-publication.mjs';

const CODE = 'FILTER_SOURCE_RECONCILIATION_V2_20261030';
const read = name => JSON.parse(fs.readFileSync(name, 'utf8').replace(/^\uFEFF/, ''));
const semanticKey = row => JSON.stringify([row.make, row.model, row.model_year, row.chassis, row.engine_code, row.body,
  row.product_type, row.reference_scheme, row.normalized_value, row.fitment_condition, row.source_dimensions]);

function inputs(sourceCode) {
  const previous = 'outputs/partmaster-filters-20261030';
  const original = read(`${previous}/source-rows.json`);
  const raw = read(`${previous}/source-raw.json`);
  const replay = read(`${previous}/identity-replay.json`);
  const normalized = normalizeSource(original, raw, replay).filter(row => ['oil_filter', 'air_filter'].includes(row.product_type));
  const seen = new Set(normalized.map(semanticKey));
  const recovered = normalizeArchivedRawFilters(raw, original).filter(row => ['oil_filter', 'air_filter'].includes(row.product_type)).filter(row => {
    const key = semanticKey(row);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const books = read('outputs/toyota-nissan-filter-sources-20261030/validated/extracted-workbooks.json');
  const selectors = normalizeRycoV01Vehicles(books);
  const partmaster = [...normalized, ...recovered].map(row => ({ ...row, original_source_code: 'PARTMASTER_ALL_MODELS_OIL_AIR_20261030' }));
  const v01 = normalizeRycoV01Workbooks(books).map(row => ({ ...row, original_source_code: row.source_code }));
  const bodyResolutions = read('scripts/catalog/partmaster-filter-identity-resolutions.json');
  const combined = enrichGenerationSourceEvidence([...partmaster, ...v01], replay, selectors, bodyResolutions)
    .map(row => ({ ...row, source_code: sourceCode }));
  return { combined, recovered, selectors, books,
    originals: [...original, ...books.flatMap(book => book.rows)],
    manifest: [...read(`${previous}/source-manifest.json`), ...books.map(book => book.manifest)],
    counts: { partmaster_original_rows: normalized.length, recovered_raw_rows: recovered.length,
      toyota_nissan_product_rows: v01.length, identity_selector_rows: selectors.length } };
}

function addIdentityRecords(publication, selectors, sourceCode) {
  const records = publication.tables.catalog_source_records;
  for (const selector of selectors) {
    records.push({ id: publicationId(selector.source_row_id, sourceCode), batch_id: publicationId(selector.source_file, sourceCode),
      sheet_name: selector.source_sheet, row_number: selector.source_row, raw_values: selector.raw_values,
      normalized_values: { ...selector, source_code: sourceCode, original_source_code: selector.source_code },
      parse_status: 'accepted', parse_notes: ['vehicle_identity_only_not_a_filter_fitment'], source_record_hash: digest(selector) });
  }
  for (const batch of publication.tables.catalog_import_batches) {
    const rows = records.filter(row => row.batch_id === batch.id);
    batch.sheet_name = 'multiple_source_sheets';
    batch.row_count = rows.length;
    batch.accepted_count = rows.filter(row => row.parse_status === 'accepted').length;
    batch.review_count = rows.filter(row => row.parse_status === 'review').length;
    batch.rejected_count = rows.filter(row => row.parse_status === 'skipped').length;
  }
}

function retainPublicationDelta(publication) {
  const tables = publication.tables;
  tables.vehicle_catalog_part_reference_fitments = tables.vehicle_catalog_part_reference_fitments
    .filter(row => row.fitment_status === 'published');
  const proofs = new Set(tables.vehicle_catalog_part_reference_fitments.flatMap(row => row.metadata.source_row_ids));
  for (const row of tables.vehicle_catalog_product_fitments) {
    for (const proof of JSON.parse(row.notes).source_row_ids) proofs.add(proof);
  }
  tables.catalog_source_records = tables.catalog_source_records.filter(row => row.normalized_values.record_kind === 'vehicle_identity'
    || proofs.has(row.normalized_values.source_row_id));
  const batchIds = new Set(tables.catalog_source_records.map(row => row.batch_id));
  tables.catalog_import_batches = tables.catalog_import_batches.filter(row => batchIds.has(row.id));
  for (const batch of tables.catalog_import_batches) {
    const rows = tables.catalog_source_records.filter(row => row.batch_id === batch.id);
    batch.row_count = rows.length;
    batch.accepted_count = rows.filter(row => row.parse_status === 'accepted').length;
    batch.review_count = rows.filter(row => row.parse_status === 'review').length;
    batch.rejected_count = rows.filter(row => row.parse_status === 'skipped').length;
  }
}

export function prepareFilterSourceGrowth(output, sourceCode = CODE) {
  const input = inputs(sourceCode);
  const data = read(path.join(output, 'before/catalog-snapshot.json'));
  const options = { resolutions: read('scripts/catalog/partmaster-generation-resolutions.json'),
    identityEvidence: read('scripts/catalog/partmaster-oil-identity-evidence.json'),
    legacyEvidence: legacyEvidence(read('outputs/ryco-filter-import-20261025/source.json'), data) };
  const result = planAllModelGenerations(input.combined, data, options);
  const summary = writeGenerationReport(output, result, data);
  const products = read(path.join(output, 'product-linking.json'));
  const publication = buildGenerationPublication({ data, facts: result.facts, candidates: result.candidates,
    products, originalRows: input.originals, manifest: input.manifest,
    source: { code: sourceCode, name: 'Partmaster and Toyota/Nissan source identity reconciliation',
      policy: sourceCode, imported_by: 'scripts/catalog/prepare-filter-source-growth.mjs',
      metadata: { original_sources_preserved: true, supplied_workbooks: input.books.map(book => book.manifest),
        selector_rows_are_identity_evidence_only: true, reused_identity_policy: 'vehicle-chassis-identity.mjs' } } });
  addIdentityRecords(publication, input.selectors, sourceCode);
  retainPublicationDelta(publication);
  const counts = writePublicationPackage(output, publication, data);
  const write = (name, value) => fs.writeFileSync(path.join(output, name), JSON.stringify(value, null, 2));
  write('source-input-audit.json', { ...input.counts, combined_part_rows: input.combined.length, product_types: ['oil_filter', 'air_filter'] });
  write('source-identity-selectors.json', input.selectors);
  write('recovered-raw-filter-facts.json', input.recovered);
  return { summary, input: input.counts, publication: counts };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  console.log(JSON.stringify(prepareFilterSourceGrowth(path.resolve(process.argv[2] ?? 'outputs/filter-source-growth-20261030'), process.argv[3] ?? CODE), null, 2));
}
