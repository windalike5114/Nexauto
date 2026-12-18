import { DEFAULT_POPULAR_VEHICLE_GROUPS } from './popular-vehicle-models.mjs';
import { groupBy, unique } from './partmaster-filter-source.mjs';
import { oilCoverageSets } from './partmaster-oil-expansion-coverage.mjs';

export function expansionPriority(coverage) {
  const definitions = new Map(DEFAULT_POPULAR_VEHICLE_GROUPS.map(group => [group.id, group]));
  const rows = coverage.per_group.map(row => {
    const current = row.baseline_knowledge;
    const definition = definitions.get(row.group_id);
    return { group_id: row.group_id, group: row.group,
      application_years: current.application_years,
      knowledge_missing_ay: current.application_years - current.covered_application_years,
      safe_new_knowledge_ay: row.projected_knowledge.covered_application_years - current.covered_application_years,
      safe_new_product_ay: row.projected_product.covered_application_years - row.baseline_product.covered_application_years,
      fleet_count: definition?.fleetCount ?? null,
      commercial_gap_proxy: definition?.fleetCount && current.application_years
        ? definition.fleetCount * (1 - current.covered_application_years / current.application_years) : null };
  });
  return { coverage_priority: [...rows].sort((left, right) => right.knowledge_missing_ay - left.knowledge_missing_ay),
    commercial_priority: rows.filter(row => row.commercial_gap_proxy !== null)
      .sort((left, right) => right.commercial_gap_proxy - left.commercial_gap_proxy) };
}

export function compactResearchQueue(plan, data) {
  const covered = oilCoverageSets(data).knowledge;
  const gaps = plan.review.filter(row => !covered.has(row.application_id));
  const rows = [...groupBy(gaps, row => [row.make, row.family, row.engine_codes.join('/'), row.series,
    row.missing_years.join(','), row.blockers.join('|')].join('|')).values()].map(group => ({
    make: group[0].make, models: unique(group.map(row => row.model)), family: group[0].family,
    engine_codes: group[0].engine_codes, series: group[0].series,
    application_ids: group.map(row => row.application_id), candidate_references: unique(group.flatMap(row => row.candidate_references)),
    missing_years: group[0].missing_years, blockers: group[0].blockers,
    missing_application_years: group.reduce((sum, row) => sum + row.years.filter(year => year >= 2000 && year <= 2026).length, 0),
    primary_proof_ids: unique(group.flatMap(row => row.primary_proof_ids)),
    required_evidence: group[0].blockers.length ? 'Resolve the stated condition using a stored discriminator and primary evidence'
      : 'Explicit matching-engine configuration coverage for every listed missing year',
    stop_condition: 'Leave review if year, engine, housing or other required conditions remain ambiguous' }));
  return rows.sort((left, right) => right.missing_application_years - left.missing_application_years);
}
