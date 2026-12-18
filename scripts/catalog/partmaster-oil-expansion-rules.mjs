import { compact, groupBy, unique } from './partmaster-filter-source.mjs';
import { chassisMatches } from './partmaster-filter-matching.mjs';

export function evidenceIndex(rows) {
  return groupBy(rows.flatMap(row => row.engine_codes.filter(Boolean).map(code => ({ ...row, indexed_engine: code }))),
    row => `${row.make}|${row.family}|${row.indexed_engine}`);
}

function engineMatches(app, row) {
  return app.engine_codes.length > 0 && app.engine_codes.every(code => row.engine_codes.includes(compact(code)))
    && (!row.displacement_cc || !app.displacement_cc || Math.abs(row.displacement_cc - app.displacement_cc) <= 110);
}

function exactBranch(app, row) {
  if (!row.precise_identity || !chassisMatches(app.make, row.series, app.series)) return false;
  if (!row.body || !app.body || row.body !== app.body) return false;
  const drive = /4WD|4X4|AWD/i.test(app.drive) ? 'awd' : /FWD/i.test(app.drive) ? 'fwd' : /RWD/i.test(app.drive) ? 'rwd' : '';
  return !row.drive || Boolean(drive && drive === row.drive);
}

function intersectYear(year, rows) {
  const configs = groupBy(rows.filter(row => row.years.includes(year)), row => row.config_key);
  let common = null;
  for (const evidence of configs.values()) {
    const references = new Set(evidence.filter(row => !row.blocked).map(row => row.reference));
    common = common === null ? references : new Set([...common].filter(value => references.has(value)));
  }
  return { references: [...(common ?? [])], configs: configs.size,
    evidence: [...configs.values()].flat(), blocked: unique([...configs.values()].flat().map(row => row.blocked).filter(Boolean)) };
}

function evaluateYears(app, rows, rule) {
  const perYear = app.years.map(year => ({ year, ...intersectYear(year, rows) }));
  const missing = perYear.filter(row => !row.configs).map(row => row.year);
  const conflicts = perYear.filter(row => row.configs && !row.references.length).map(row => row.year);
  let common = null;
  for (const year of perYear) {
    const references = new Set(year.references);
    common = common === null ? references : new Set([...common].filter(value => references.has(value)));
  }
  const references = [...(common ?? [])];
  const supportedYears = perYear.filter(row => row.references.length).map(row => row.year);
  const supported = perYear.filter(row => row.references.length);
  const partial = supported.length ? supported.reduce((values, row) => values.filter(value => row.references.includes(value)), supported[0].references) : [];
  return { safe: Boolean(references.length && !missing.length && !conflicts.length), references, rule,
    missing_years: missing, conflict_years: conflicts, supported_years: supportedYears,
    partial_references: partial,
    blockers: unique(perYear.flatMap(row => row.blocked)),
    reason: missing.length ? 'target_application_years_not_fully_supported' : conflicts.length ? 'configuration_or_condition_conflict'
      : !references.length ? 'reference_changes_within_application' : 'full_application_engine_year_reference_invariant',
    evidence: unique(perYear.flatMap(row => row.evidence.map(evidence => evidence.evidence_id))) };
}

export function decideOilExpansion(app, index) {
  const pool = index.get(`${app.make}|${app.family}|${app.engine_codes[0]}`) ?? [];
  const compatible = pool.filter(row => engineMatches(app, row));
  const general = evaluateYears(app, compatible, 'model_family_exact_engine_all_observed_configuration_year_intersection');
  if (general.safe) return general;
  const branchRows = compatible.filter(row => exactBranch(app, row) || Boolean(row.blocked && !row.precise_identity));
  const branch = evaluateYears(app, branchRows, 'stored_chassis_body_drive_resolves_reference_branch');
  return branch.safe ? branch : general;
}

export function publishedReferenceConflict(appId, proposed, data) {
  const references = new Map(data.references.filter(row => row.product_type === 'oil_filter').map(row => [row.id, row.normalized_value]));
  const referenceValues = data.referenceFits.filter(row => row.application_id === appId && row.fitment_status === 'published'
    && row.metadata?.selection_mode !== 'conditional_one_of' && references.has(row.part_reference_id)).map(row => references.get(row.part_reference_id));
  const productIds = new Set(data.fitments.filter(row => row.application_id === appId && row.fitment_status === 'published').map(row => row.product_variant_id));
  const productValues = data.identifiers.filter(row => productIds.has(row.product_variant_id)
    && row.identifier_type === 'cross_reference' && compact(row.identifier_brand ?? row.metadata?.brand) === 'RYCO')
    .map(row => compact(row.normalized_value));
  const existing = unique([...referenceValues, ...productValues]);
  return existing.length && !existing.some(value => proposed.includes(value)) ? existing : [];
}
