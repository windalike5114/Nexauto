import { groupBy, unique } from './partmaster-filter-source.mjs';
import { parseSourceDimensions, productDimensions } from './partmaster-filter-dimensions.mjs';

const key = row => `${row.product_type}|${row.reference_scheme}|${row.normalized_value ?? row.reference}`;

function verifiedConstructions(data) {
  const products = new Map((data.products ?? []).map(row => [row.id, row]));
  const references = new Map((data.references ?? []).filter(row => row.product_type === 'oil_filter').map(row => [row.id, row]));
  const result = new Map();
  for (const link of data.referenceLinks ?? []) {
    if (link.verification_status !== 'verified' || link.relation_type !== 'exact_cross_reference') continue;
    const reference = references.get(link.part_reference_id);
    const product = products.get(link.product_variant_id);
    if (!reference || !product) continue;
    const construction = productDimensions(product).construction;
    if (!construction) continue;
    const code = key(reference);
    if (!result.has(code)) result.set(code, []);
    result.get(code).push({ construction, sku: product.sku });
  }
  return result;
}

export function reviewGenerationConstructionBranches(candidates, data) {
  const known = verifiedConstructions(data);
  const conflicts = [];
  for (const rows of groupBy(candidates.filter(row => row.product_type === 'oil_filter'), row => row.application_id).values()) {
    const evidence = rows.filter(row => row.status === 'generation_candidate').flatMap(row =>
      (known.get(key(row)) ?? []).map(item => ({ reference_scheme: row.reference_scheme, reference: row.reference, ...item })));
    if (new Set(evidence.map(row => row.construction)).size <= 1) continue;
    const reason = 'incompatible_filter_constructions_require_housing_or_date';
    conflicts.push({ application_id: rows[0].application_id, make: rows[0].make, model: rows[0].model,
      series: rows[0].series, engine: rows[0].engine, reason, evidence });
    for (const row of rows) {
      row.status = 'review';
      row.issues = unique([...row.issues, reason]);
    }
  }
  return conflicts;
}

export function reviewSourceConstructionBranches(candidates, records, facts) {
  const sources = new Map(facts.map(row => [row.source_row_id, row]));
  const byApplication = groupBy(candidates.filter(row => row.product_type === 'oil_filter'), row => row.application_id);
  const conflicts = [];
  for (const [applicationId, rows] of groupBy(records.filter(row => row.product_type === 'oil_filter'
    && !row.issues.includes('manufacturer_construction_conflict')), row => row.application_id)) {
    const evidence = rows.flatMap(row => {
      const source = sources.get(row.source_row_id);
      const construction = parseSourceDimensions(source).construction;
      return construction ? [{ reference: row.reference, construction, condition: source.fitment_condition,
        source_row_id: row.source_row_id, years: row.years }] : [];
    });
    if (new Set(evidence.map(row => row.construction)).size < 2) continue;
    const reason = 'source_construction_change_requires_housing_or_date';
    conflicts.push({ application_id: applicationId, reason, evidence });
    for (const candidate of byApplication.get(applicationId) ?? []) {
      candidate.status = 'review';
      candidate.issues = unique([...candidate.issues, reason]);
    }
  }
  return conflicts;
}
