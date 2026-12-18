import { digest, groupBy, unique } from './partmaster-filter-source.mjs';

export const PARTMASTER_GENERATION_SOURCE = 'PARTMASTER_ALL_MODELS_OIL_AIR_20261030';
const referenceKey = row => `${row.product_type}|${row.reference_scheme}|${row.normalized_value ?? row.reference}`;
const productKey = row => `${row.application_id}|${row.product_variant_id}|${row.position}`;

export function publicationId(value, sourceCode = PARTMASTER_GENERATION_SOURCE) {
  const hash = digest([sourceCode, value]);
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-5${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

const excludedItem = row => /SUMP PLUG/i.test(row.title) && !/FILTER/i.test(row.title)
  || /FILTER KIT/i.test(row.title) || /Includes\s+R\d+P\s+and/i.test(row.fitment_condition);

function registrations(facts, data, source) {
  const existing = new Map(data.references.map(row => [referenceKey(row), row.id]));
  const groups = groupBy(facts.filter(row => !excludedItem(row)), referenceKey);
  const references = [], schemes = [];
  for (const [key, rows] of groups) {
    const row = rows[0];
    if (!existing.has(key)) {
      const id = source.identify(key);
      existing.set(key, id);
      references.push({ id, product_type: row.product_type, reference_scheme: row.reference_scheme,
        reference_value: row.reference_value, normalized_value: row.normalized_value, lifecycle_status: 'unknown',
        metadata: { source_code: source.code, source_row_ids: rows.map(item => item.source_row_id) } });
    }
    if (!data.schemes.some(scheme => scheme.product_type === row.product_type && scheme.code === row.reference_scheme)) {
      schemes.push({ product_type: row.product_type, code: row.reference_scheme, name: `${row.reference_brand} catalogue reference`,
        issuer: row.reference_brand, active: true, metadata: { source_code: source.code } });
    }
  }
  return { references, schemes: [...groupBy(schemes, row => `${row.product_type}|${row.code}`).values()].map(rows => rows[0]), referenceIds: existing };
}

function referenceFitments(candidates, facts, data, registrations, source) {
  const bySource = new Map(facts.map(row => [row.source_row_id, row]));
  const rows = [], skipped = [];
  for (const candidate of candidates) {
    const referenceId = registrations.referenceIds.get(referenceKey(candidate));
    if (!referenceId) { skipped.push({ ...candidate, reason: 'accessory_or_kit_excluded' }); continue; }
    const previous = data.referenceFits.filter(row => row.application_id === candidate.application_id && row.part_reference_id === referenceId);
    if (previous.some(row => row.fitment_status === 'published' && row.metadata?.selection_mode !== 'conditional_one_of')) {
      skipped.push({ ...candidate, reason: 'reference_already_published' }); continue;
    }
    const rejected = previous.some(row => row.fitment_status === 'rejected');
    const published = candidate.status === 'generation_candidate' && candidate.full_application_scope && !rejected;
    const proof = candidate.proof_ids.map(id => bySource.get(id));
    rows.push({ application_id: candidate.application_id, part_reference_id: referenceId, position: 'vehicle',
      data_source_id: source.id, import_batch_id: source.identify(proof[0].source_file),
      fitment_status: published ? 'published' : 'review', confidence: published ? 'high' : 'review',
      source_row_numbers: unique(proof.map(row => row.source_row)).sort((a, b) => a - b),
      match_reasons: candidate.identity_methods,
      metadata: { policy: source.policy,
        source_code: source.code, confidence_basis: 'user_approved_same_generation_exact_engine_inference',
        observed_years: candidate.observed_years, inferred_years: candidate.inferred_years,
        supported_years: candidate.years, application_years: candidate.application_years,
        full_application_scope: candidate.full_application_scope, source_row_ids: candidate.proof_ids,
        original_source_codes: unique(proof.map(row => row.original_source_code).filter(Boolean)),
        identity_evidence_row_ids: unique(proof.flatMap(row => row.identity_selector_proof_ids ?? [])),
        partmaster_replay_vehicle_ids: unique(proof.flatMap(row => row.replay_vehicle_ids ?? [])),
        publication_blockers: [...candidate.issues, ...(rejected ? ['existing_rejected_reference_relationship'] : [])] } });
  }
  return { rows, skipped };
}

function sourceRows(facts, publishedReferences, originalRows, source) {
  const accepted = new Set(publishedReferences.filter(row => row.fitment_status === 'published').flatMap(row => row.metadata.source_row_ids));
  const original = new Map(originalRows.map(row => [`${row.file}|${row.sheet}|${row.row}`, row.values]));
  const records = facts.map(row => ({ id: source.identify(row.source_row_id), batch_id: source.identify(row.source_file),
    sheet_name: row.source_sheet, row_number: row.source_row,
    raw_values: original.get(`${row.source_file}|${row.source_sheet}|${row.source_row}`) ?? {}, normalized_values: row,
    parse_status: excludedItem(row) ? 'skipped' : accepted.has(row.source_row_id) ? 'accepted' : 'review',
    parse_notes: unique([...row.issues, ...(excludedItem(row) ? ['accessory_or_kit_excluded_from_filter_fitments'] : [])]),
    source_record_hash: digest(row) }));
  return records;
}

function batches(facts, records, manifest, source) {
  const hashes = new Map(manifest.map(row => [row.file, row.sha256]));
  return [...groupBy(facts, row => row.source_file)].map(([file, rows]) => {
    const id = source.identify(file);
    const batchRows = records.filter(row => row.batch_id === id);
    return { id, data_source_id: source.id, source_file: file, source_file_hash: hashes.get(file) ?? null,
      sheet_name: rows[0].source_sheet, import_status: 'parsed', row_count: batchRows.length,
      accepted_count: batchRows.filter(row => row.parse_status === 'accepted').length,
      review_count: batchRows.filter(row => row.parse_status === 'review').length,
      rejected_count: batchRows.filter(row => row.parse_status === 'skipped').length,
      imported_by: source.imported_by,
      metadata: { source_code: source.code, generation_inference_authorized: true } };
  });
}

function productFitments(products, data, source) {
  const rows = [], before = [];
  for (const candidate of products.filter(row => row.status === 'generation_product_candidate')) {
    const previous = data.fitments.find(row => productKey(row) === productKey(candidate));
    if (previous && !['draft', 'review'].includes(previous.fitment_status)) throw new Error(`Unexpected product state: ${productKey(candidate)}`);
    if (previous) before.push(previous);
    rows.push({ application_id: candidate.application_id, product_variant_id: candidate.product_variant_id,
      position: candidate.position, fitment_status: 'published', source: source.code,
      notes: JSON.stringify({ policy: source.policy,
        confidence_basis: 'user_approved_generation_inference_and_verified_existing_cross_reference',
        references: candidate.references, application_years: candidate.application_years,
        source_row_ids: candidate.proof_ids, specification_differences: candidate.specification_differences }) });
  }
  return { rows, before };
}

export function buildGenerationPublication(input) {
  const { facts, candidates, products, data, originalRows, manifest } = input;
  if (facts.some(row => !['oil_filter', 'air_filter'].includes(row.product_type))) throw new Error('Only oil and air filters are authorized');
  const source = publicationSource(input.source);
  if (facts.some(row => row.source_code && row.source_code !== source.code)) throw new Error('Source namespace mismatch');
  const registry = registrations(facts, data, source);
  const references = referenceFitments(candidates, facts, data, registry, source);
  const records = sourceRows(facts, references.rows, originalRows, source);
  const linked = productFitments(products, data, source);
  return { source_code: source.code, source_id: source.id, snapshot_at: data.completed_at,
    tables: { catalog_data_sources: [{ id: source.id, code: source.code,
      name: source.name, source_kind: 'product_catalogue',
      vehicle_identity_priority: 100, product_fitment_priority: 30, active: true,
      metadata: { source_archive: source.archive_code, generation_inference_authorized: true, ...source.metadata } }],
    catalog_reference_schemes: registry.schemes, catalog_part_references: registry.references,
    catalog_import_batches: batches(facts, records, manifest, source), catalog_source_records: records,
    vehicle_catalog_part_reference_fitments: references.rows, vehicle_catalog_product_fitments: linked.rows },
    before_products: linked.before, skipped_references: references.skipped,
    source_hash: digest(facts), snapshot_hash: digest(data) };
}

function publicationSource(configuration = {}) {
  const code = configuration.code ?? PARTMASTER_GENERATION_SOURCE;
  if (!/^[A-Z0-9_]+$/.test(code)) throw new Error('Invalid source code');
  return { code, id: publicationId('source', code), identify: value => publicationId(value, code),
    name: configuration.name ?? 'Partmaster oil and air filter generation fitments 2026-10-30',
    archive_code: configuration.archive_code ?? (code === PARTMASTER_GENERATION_SOURCE ? 'PARTMASTER_USER_ARCHIVE_20261030' : code),
    policy: configuration.policy ?? 'PARTMASTER_ALL_MODELS_OIL_AIR_GENERATION_INFERENCE_V1_20261030',
    imported_by: configuration.imported_by ?? 'scripts/catalog/prepare-partmaster-generation-publication.mjs',
    metadata: configuration.metadata ?? {} };
}
