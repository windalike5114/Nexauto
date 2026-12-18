import { compact, digest, groupBy, unique } from './partmaster-filter-source.mjs';
import { chassisMatches } from './partmaster-filter-matching.mjs';
import { generationContext, GENERATION_FILTER_TYPES, inclusiveGenerationYears, matchGeneration, sourceVehicleKey } from './partmaster-generation-identity.mjs';
import { generationConditions } from './partmaster-generation-conditions.mjs';
import { reviewGenerationConstructionBranches, reviewSourceConstructionBranches } from './partmaster-generation-construction.mjs';

export const GENERATION_POLICY = 'PARTMASTER_ALL_MODELS_OIL_AIR_GENERATION_INFERENCE_V1_20261030';

function sourceFact(source, identity) {
  const years = inclusiveGenerationYears(source, identity.matches);
  const problems = [identity.reason, identity.identity_review ? 'generation_identity_inferred' : null].filter(Boolean);
  if (!years.includes(source.model_year) && identity.method !== 'adjacent_sample_year_same_generation') {
    problems.push('sample_year_outside_production_interval');
  }
  return { ...source, vehicle_key: sourceVehicleKey(source), generation_years: years,
    scope_basis: source.production_from ? 'selected_vehicle_production_range' : identity.matches.length
      ? 'matching_catalogue_generation_years' : 'generation_bounds_unresolved_sample_retained',
    match_method: identity.method ?? null, application_ids: identity.matches.map(app => app.application_id),
    nearby_application_ids: identity.nearby, issues: problems,
    source_fact_retained: true, inferred_years: years.filter(year => year !== source.model_year) };
}

function inspectSource(fact, identity, resolutions, identityEvidence) {
  return identity.matches.map(app => {
    const years = app.years.filter(year => fact.generation_years.includes(year));
    const scoped = generationConditions(fact, app, years, resolutions);
    const issues = [...fact.issues, ...scoped.reasons];
    if (identityEvidence.some(row => row.make === app.make && compact(row.series) === compact(app.series)
      && app.engine_codes.includes(compact(row.engine_code)) && app.years.some(year => year < row.minimum_supported_year))) {
      issues.push('manufacturer_generation_year_identity_conflict');
    }
    if (!scoped.years.length) issues.push('no_queryable_years_in_condition_scope');
    return { application_id: app.application_id, make: app.make, model: app.model, series: app.series,
      engine: app.engine, engine_codes: app.engine_codes, body: app.body, drive: app.drive,
      product_type: fact.product_type, reference_scheme: fact.reference_scheme, reference: fact.normalized_value,
      source_row_id: fact.source_row_id, source_vehicle_key: fact.vehicle_key,
      source_sample_year: fact.model_year, source_query_vehicle_id: fact.partmaster_vehicle_id,
      years: scoped.years, application_years: app.years,
      observed_years: scoped.years.filter(year => year === fact.model_year),
      inferred_years: scoped.years.filter(year => year !== fact.model_year),
      confidence: 'generation_inferred', identity_method: identity.method,
      issues: unique(issues), transition_years: scoped.transition_years, resolution_id: scoped.resolution_id };
  });
}

function referenceChanges(group, evidence, applications) {
  const first = group[0];
  if (first.reference_scheme !== 'ryco') return false;
  const app = applications.get(first.application_id);
  const rows = evidence.filter(row => row.make === app.make && row.family === app.family && !row.blocked
    && row.engine_codes.length === 1 && row.engine_codes[0] === app.engine_codes[0]
    && chassisMatches(app.make, row.series, app.series)
    && (first.product_type !== 'air_filter' || row.body === app.body));
  const proposed = new Set(group.filter(row => !row.issues.length).map(row => row.reference));
  if (!proposed.size) return false;
  for (const year of app.years) {
    const refs = rows.filter(row => row.years.includes(year)).map(row => row.reference);
    if (refs.length && !refs.some(ref => proposed.has(ref))) return true;
  }
  return false;
}

function aggregateCandidates(records, legacyEvidence, apps) {
  const applications = new Map(apps.map(app => [app.application_id, app]));
  const changedComponents = new Set();
  for (const group of groupBy(records, row => `${row.application_id}|${row.product_type}|${row.reference_scheme}`).values()) {
    const observations = groupBy(group.filter(row => !row.issues.length), row => `${row.source_vehicle_key}|${row.source_sample_year}`);
    let common = null;
    for (const rows of observations.values()) {
      const refs = new Set(rows.map(row => row.reference));
      common = common === null ? refs : new Set([...common].filter(ref => refs.has(ref)));
    }
    const legacy = legacyEvidence.filter(row => row.product_type === group[0].product_type);
    if ((observations.size > 1 && !common.size) || referenceChanges(group, legacy, applications)) {
      changedComponents.add(`${group[0].application_id}|${group[0].product_type}`);
    }
  }
  for (const row of records) {
    if (changedComponents.has(`${row.application_id}|${row.product_type}`)) {
      row.issues = unique([...row.issues, 'known_same_generation_reference_change_requires_split']);
    }
  }
  return [...groupBy(records, row => `${row.application_id}|${row.product_type}|${row.reference_scheme}|${row.reference}`).values()].map(group => {
    const first = group[0];
    const supported = group.filter(row => !row.issues.length);
    const years = unique((supported.length ? supported : group).flatMap(row => row.years)).sort((a, b) => a - b);
    const observed = unique(group.flatMap(row => row.observed_years)).filter(year => years.includes(year)).sort((a, b) => a - b);
    const issues = supported.length ? [] : unique(group.flatMap(row => row.issues));
    return { application_id: first.application_id, make: first.make, model: first.model, series: first.series,
      engine: first.engine, engine_codes: first.engine_codes, body: first.body, product_type: first.product_type,
      reference_scheme: first.reference_scheme, reference: first.reference, years,
      observed_years: observed, inferred_years: years.filter(year => !observed.includes(year)),
      application_years: first.application_years, full_application_scope: first.application_years.every(year => years.includes(year)),
      confidence: 'generation_inferred', status: issues.length ? 'review' : 'generation_candidate', issues,
      proof_ids: unique((supported.length ? supported : group).map(row => row.source_row_id)),
      other_review_proof_ids: group.filter(row => row.issues.length).map(row => row.source_row_id),
      identity_methods: unique(group.map(row => row.identity_method)) };
  });
}

export function planAllModelGenerations(sourceRows, data, options = {}) {
  const sources = sourceRows.filter(row => GENERATION_FILTER_TYPES.includes(row.product_type));
  const context = generationContext(data);
  const cache = new Map();
  const facts = [], records = [];
  for (const source of sources) {
    const key = sourceVehicleKey(source);
    if (!cache.has(key)) cache.set(key, matchGeneration(source, context));
    const identity = cache.get(key);
    const fact = sourceFact(source, identity);
    facts.push(fact);
    records.push(...inspectSource(fact, identity, options.resolutions ?? [], options.identityEvidence ?? []));
  }
  const candidates = aggregateCandidates(records, options.legacyEvidence ?? [], context.applications);
  const constructionConflicts = [...reviewGenerationConstructionBranches(candidates, data),
    ...reviewSourceConstructionBranches(candidates, records, facts)];
  const vehicles = [...groupBy(facts, row => row.vehicle_key)].map(([key, rows]) => ({ vehicle_key: key,
    make: rows[0].make, model: rows[0].model, engine: rows[0].engine, chassis: rows[0].chassis,
    sample_year: rows[0].model_year, generation_years: unique(rows.flatMap(row => row.generation_years)).sort((a, b) => a - b),
    source_rows: rows.length, source_row_ids: rows.map(row => row.source_row_id),
    application_ids: unique(rows.flatMap(row => row.application_ids)), issues: unique(rows.flatMap(row => row.issues)),
    match_methods: unique(rows.map(row => row.match_method).filter(Boolean)) }));
  return { policy: GENERATION_POLICY, generated_at: new Date().toISOString(), snapshot_at: data.completed_at,
    source_hash: digest(sources), snapshot_hash: digest(data), applied: false,
    applications: context.applications, facts, records, candidates, vehicles, constructionConflicts };
}
