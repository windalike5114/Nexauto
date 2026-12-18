import { compact, digest, groupBy, unique } from './partmaster-filter-source.mjs';
import { enrichApplications } from './partmaster-filter-matching.mjs';
import { dimensionConflicts } from './partmaster-filter-dimensions.mjs';
import { oilFamily, prepareOilEvidence } from './partmaster-oil-evidence.mjs';
import { decideOilExpansion, evidenceIndex, publishedReferenceConflict } from './partmaster-oil-expansion-rules.mjs';
import { corroborateOilYears, prepareOilSecondary, secondaryLedgerRows } from './partmaster-oil-year-corroboration.mjs';

export const OIL_EXPANSION_POLICY = 'PARTMASTER_MODEL_ENGINE_YEAR_INVARIANT_V1_20261030';

function productContext(data) {
  const allProducts = new Map(data.products.filter(row => /^NOF\d+$/.test(row.sku)).map(row => [row.id, row]));
  const products = new Map(data.products.filter(row => /^NOF\d+$/.test(row.sku) && row.active
    && row.stock > 0 && Number(row.price) > 0).map(row => [row.id, row]));
  const references = new Map(data.references.filter(row => row.product_type === 'oil_filter'
    && row.reference_scheme === 'ryco').map(row => [row.id, row]));
  const verified = groupBy(data.referenceLinks.filter(row => references.has(row.part_reference_id)
    && row.verification_status === 'verified' && row.relation_type === 'exact_cross_reference'
    && products.has(row.product_variant_id)), row => references.get(row.part_reference_id).normalized_value);
  const identifiers = groupBy(data.identifiers.filter(row => row.identifier_type === 'cross_reference'
    && compact(row.identifier_brand ?? row.metadata?.brand) === 'RYCO'
    && !['rejected', 'conflict'].includes(row.verification_status)
    && products.has(row.product_variant_id)), row => compact(row.normalized_value));
  const unavailable = groupBy(data.identifiers.filter(row => row.identifier_type === 'cross_reference'
    && compact(row.identifier_brand ?? row.metadata?.brand) === 'RYCO'
    && !['rejected', 'conflict'].includes(row.verification_status)
    && allProducts.has(row.product_variant_id) && !products.has(row.product_variant_id)), row => compact(row.normalized_value));
  return { products, verified, identifiers, unavailable, allProducts };
}

function chooseProduct(reference, evidence, context) {
  const verifiedIds = unique((context.verified.get(reference) ?? []).map(row => row.product_variant_id));
  const candidateIds = unique((context.identifiers.get(reference) ?? []).map(row => row.product_variant_id));
  const ids = unique([...verifiedIds, ...candidateIds]);
  if (ids.length > 1) return { status: 'multi_candidate', skus: ids.map(id => context.products.get(id).sku) };
  if (!ids.length) {
    const unavailable = unique((context.unavailable.get(reference) ?? []).map(row => context.allProducts.get(row.product_variant_id).sku));
    return { status: unavailable.length ? 'product_unavailable' : 'product_missing', skus: unavailable };
  }
  const product = context.products.get(ids[0]);
  if (!verifiedIds.includes(product.id)) return { status: 'cross_reference_verification_needed', skus: [product.sku] };
  const differences = unique(evidence.filter(row => row.provider === 'Partmaster').flatMap(row => dimensionConflicts({
    title: row.title, source_dimensions: row.source_dimensions ?? '' }, product)));
  const critical = differences.filter(value => /thread_size_conflict|construction_conflict/.test(value));
  return critical.length ? { status: 'critical_specification_conflict', skus: [product.sku], differences }
    : { status: 'verified_existing_cross_reference', product, skus: [product.sku], differences };
}

function referenceProof(reference, decision, ledger) {
  return decision.evidence.map(id => ledger.get(id)).filter(row => row && row.reference === reference && !row.blocked);
}

function applicationProposal(app, reference, decision, proof) {
  return { application_id: app.application_id, make: app.make, model: app.model, family: app.family,
    series: app.series, engine: app.engine, engine_codes: app.engine_codes, body: app.body_style,
    drive: app.drive, years: app.years, product_type: 'oil_filter', reference_scheme: 'ryco',
    reference, rule: decision.rule, proof_ids: unique(proof.map(row => row.evidence_id)),
    corroborated_years: decision.corroborated_years ?? [],
    partmaster_proof_ids: unique(proof.filter(row => row.provider === 'Partmaster').map(row => row.evidence_id)),
    evidence_providers: unique(proof.map(row => row.provider)) };
}

function existingReference(appId, reference, data) {
  const ids = new Set(data.references.filter(row => row.product_type === 'oil_filter'
    && row.reference_scheme === 'ryco' && row.normalized_value === reference).map(row => row.id));
  return data.referenceFits.some(row => row.application_id === appId && ids.has(row.part_reference_id)
    && row.fitment_status === 'published' && row.metadata?.selection_mode !== 'conditional_one_of');
}

function inspectProduct(proposal, proof, context, data, output) {
  const selection = chooseProduct(proposal.reference, proof, context);
  if (selection.status !== 'verified_existing_cross_reference') {
    output.productReview.push({ ...proposal, reason: selection.status, candidate_skus: selection.skus });
    return;
  }
  const product = selection.product;
  const previous = data.fitments.filter(row => row.application_id === proposal.application_id && row.product_variant_id === product.id);
  if (previous.some(row => row.fitment_status === 'published')) return;
  if (previous.some(row => row.fitment_status === 'rejected')) {
    output.conflicts.push({ ...proposal, reason: 'existing_rejected_product_fitment', sku: product.sku });
    return;
  }
  output.safeProducts.push({ ...proposal, product_variant_id: product.id, sku: product.sku, position: 'engine',
    product_rule: selection.status, catalog_dimension_differences: selection.differences,
    before_status: previous.find(row => row.position === 'engine')?.fitment_status ?? null });
}

function inspectApplication(app, index, ledger, context, data, output, secondary) {
  const decision = corroborateOilYears(app, decideOilExpansion(app, index), secondary);
  for (const row of secondaryLedgerRows(decision, app)) ledger.set(row.evidence_id, row);
  if (!decision.safe) {
    output.review.push({ application_id: app.application_id, make: app.make, model: app.model, family: app.family,
      series: app.series, engine: app.engine, engine_codes: app.engine_codes, years: app.years,
      reason: decision.reason, supported_years: decision.supported_years,
      missing_years: decision.missing_years, conflict_years: decision.conflict_years, blockers: decision.blockers,
      candidate_references: decision.partial_references, primary_proof_ids: decision.evidence,
      secondary_rejected_combined_ranges: decision.secondary_rejected_combined_ranges ?? [] });
    return;
  }
  const conflict = publishedReferenceConflict(app.application_id, decision.references, data);
  if (conflict.length) {
    output.conflicts.push({ application_id: app.application_id, make: app.make, model: app.model, engine: app.engine,
      reason: 'existing_published_reference_disagrees', existing: conflict, proposed: decision.references });
    return;
  }
  for (const reference of decision.references) {
    const proof = referenceProof(reference, decision, ledger);
    if (!proof.some(row => row.provider === 'Partmaster')) continue;
    const proposal = applicationProposal(app, reference, decision, proof);
    if (!existingReference(app.application_id, reference, data)) output.safeReferences.push(proposal);
    inspectProduct(proposal, proof, context, data, output);
  }
}

function attachTargetScope(apps, rows) {
  const partmasterKeys = new Set(rows.filter(row => row.provider === 'Partmaster')
    .flatMap(row => row.engine_codes.map(code => `${row.make}|${row.family}|${code}`)));
  return apps.filter(app => app.years.length && app.engine_codes.length
    && app.engine_codes.some(code => partmasterKeys.has(`${app.make}|${app.family}|${code}`)));
}

function identityReview(app, evidence) {
  const matches = evidence.filter(row => row.make === app.make && compact(row.series) === compact(app.series)
    && app.engine_codes.includes(compact(row.engine_code)) && app.years.some(year => year < row.minimum_supported_year));
  return matches.length ? { application_id: app.application_id, make: app.make, model: app.model, series: app.series,
    engine: app.engine, years: app.years, reason: 'application_years_precede_manufacturer_release', evidence: matches } : null;
}

function deduplicate(rows, keyOf) {
  return [...groupBy(rows, keyOf).values()].map(group => ({ ...group[0],
    references: unique(group.map(row => row.reference)), proof_ids: unique(group.flatMap(row => row.proof_ids)),
    partmaster_proof_ids: unique(group.flatMap(row => row.partmaster_proof_ids)) }));
}

export function planPartmasterOilExpansion(partmasterRows, rycoSource, data, secondarySource = { rows: [] }, identityEvidence = []) {
  const apps = enrichApplications(data).map(app => ({ ...app, family: oilFamily(app.make, app.model) }));
  const evidence = prepareOilEvidence(partmasterRows, rycoSource, apps);
  const index = evidenceIndex(evidence.rows);
  const ledger = new Map(evidence.rows.map(row => [row.evidence_id, row]));
  const context = productContext(data);
  const secondary = prepareOilSecondary(secondarySource);
  const output = { safeReferences: [], safeProducts: [], productReview: [], review: [], conflicts: [], catalogReview: [] };
  const targets = attachTargetScope(apps, evidence.rows);
  for (const app of targets) {
    const invalid = identityReview(app, identityEvidence);
    if (invalid) output.catalogReview.push(invalid);
    else inspectApplication(app, index, ledger, context, data, output, secondary);
  }
  output.safeProducts = deduplicate(output.safeProducts, row => `${row.application_id}|${row.product_variant_id}|engine`);
  return { policy: OIL_EXPANSION_POLICY, generated_at: new Date().toISOString(), snapshot_at: data.completed_at,
    snapshot_hash: digest(data), source_hash: digest(partmasterRows), applied: false,
    secondary_hash: digest(secondarySource), applications: apps, targets,
    evidence: [...ledger.values()], partmasterEvidence: evidence.partmaster,
    ...output };
}
