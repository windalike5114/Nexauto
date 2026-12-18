import { compact, groupBy, unique } from './partmaster-filter-source.mjs';
import { dimensionConflicts } from './partmaster-filter-dimensions.mjs';

function existingReferences(appId, type, scheme, data) {
  const references = new Map(data.references.filter(row => row.product_type === type
    && row.reference_scheme === scheme).map(row => [row.id, row.normalized_value]));
  const values = data.referenceFits.filter(row => row.application_id === appId && row.fitment_status === 'published'
    && row.metadata?.selection_mode !== 'conditional_one_of' && references.has(row.part_reference_id))
    .map(row => references.get(row.part_reference_id));
  if (type !== 'oil_filter' || scheme !== 'ryco') return unique(values);
  const ids = new Set(data.fitments.filter(row => row.application_id === appId && row.fitment_status === 'published')
    .map(row => row.product_variant_id));
  return unique([...values, ...data.identifiers.filter(row => ids.has(row.product_variant_id)
    && row.identifier_type === 'cross_reference' && compact(row.identifier_brand ?? row.metadata?.brand) === 'RYCO')
    .map(row => compact(row.normalized_value))]);
}

export function reviewPublishedGenerationConflicts(plan, data) {
  const conflicts = [];
  for (const group of groupBy(plan.candidates, row => `${row.application_id}|${row.product_type}|${row.reference_scheme}`).values()) {
    const first = group[0];
    const proposed = group.filter(row => row.status === 'generation_candidate').map(row => row.reference);
    const existing = existingReferences(first.application_id, first.product_type, first.reference_scheme, data);
    if (!proposed.length || !existing.length || existing.some(value => proposed.includes(value))) continue;
    conflicts.push({ application_id: first.application_id, product_type: first.product_type,
      reference_scheme: first.reference_scheme, existing, proposed, reason: 'existing_published_reference_disagrees' });
    for (const row of group) {
      row.status = 'review';
      row.issues = unique([...row.issues, 'existing_published_reference_disagrees']);
    }
  }
  return conflicts;
}

function selectProduct(candidate, data, facts) {
  const refs = new Set(data.references.filter(row => row.product_type === candidate.product_type
    && row.reference_scheme === candidate.reference_scheme && row.normalized_value === candidate.reference).map(row => row.id));
  const verified = unique(data.referenceLinks.filter(row => refs.has(row.part_reference_id)
    && row.relation_type === 'exact_cross_reference' && row.verification_status === 'verified').map(row => row.product_variant_id));
  const identifiers = candidate.reference_scheme === 'ryco' ? unique(data.identifiers.filter(row => row.identifier_type === 'cross_reference'
    && compact(row.identifier_brand ?? row.metadata?.brand) === 'RYCO' && compact(row.normalized_value) === candidate.reference
    && !['rejected', 'conflict'].includes(row.verification_status)).map(row => row.product_variant_id)) : [];
  const products = data.products.filter(row => unique([...verified, ...identifiers]).includes(row.id) && /^NOF\d+$/.test(row.sku));
  if (products.length !== 1) return { reason: products.length ? 'multiple_product_candidates' : 'no_established_nexauto_product_cross_reference', skus: products.map(row => row.sku) };
  const product = products[0];
  if (!verified.includes(product.id)) return { reason: 'product_cross_reference_needs_verification', skus: [product.sku] };
  if (!product.active || product.stock <= 0 || Number(product.price) <= 0) return { reason: 'product_not_sellable', skus: [product.sku] };
  const dimensions = unique(candidate.proof_ids.flatMap(id => dimensionConflicts(facts.get(id), product)));
  if (dimensions.some(value => /thread_size_conflict|construction_conflict/.test(value))) return { reason: 'critical_product_specification_conflict', skus: [product.sku], dimensions };
  return { product, dimensions };
}

export function linkGenerationProducts(plan, data) {
  const facts = new Map(plan.facts.map(row => [row.source_row_id, row]));
  const rows = [];
  for (const candidate of plan.candidates.filter(row => row.product_type === 'oil_filter'
    && row.status === 'generation_candidate' && row.full_application_scope)) {
    const selection = selectProduct(candidate, data, facts);
    if (!selection.product) { rows.push({ ...candidate, status: 'product_review', ...selection }); continue; }
    const product = selection.product;
    const previous = data.fitments.filter(row => row.application_id === candidate.application_id && row.product_variant_id === product.id);
    const status = previous.some(row => row.fitment_status === 'published') ? 'existing_published'
      : previous.some(row => row.fitment_status === 'rejected') ? 'existing_rejected_requires_review' : 'generation_product_candidate';
    rows.push({ ...candidate, status, product_variant_id: product.id, sku: product.sku,
      position: 'engine', specification_differences: selection.dimensions });
  }
  return [...groupBy(rows, row => `${row.application_id}|${row.product_variant_id ?? row.reference_scheme + '|' + row.reference}|${row.status}`)
    .values()].map(group => ({ ...group[0], references: unique(group.map(row => row.reference)),
      proof_ids: unique(group.flatMap(row => row.proof_ids)) }));
}
