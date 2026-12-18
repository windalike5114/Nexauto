import { DEFAULT_POPULAR_VEHICLE_GROUPS } from './popular-vehicle-models.mjs';
import { bodyType, compact, engineCode, groupBy, unique } from './partmaster-filter-source.mjs';
import { dimensionConflicts } from './partmaster-filter-dimensions.mjs';

const byId = (rows, key) => new Map(rows.map(row => [row[key], row]));

export function enrichApplications(data) {
  const makes = byId(data.makes, 'make_id');
  const models = byId(data.models, 'model_id');
  const series = byId(data.series, 'series_id');
  const variants = byId(data.variants, 'variant_id');
  const engines = byId(data.engines, 'powertrain_id');
  const codes = byId(data.engineCodes, 'engine_code_id');
  const years = groupBy(data.years, row => row.application_id);
  const engineCodes = groupBy(data.powertrainEngineCodes, row => row.powertrain_id);
  return data.applications.filter(row => row.status === 'active').map(row => {
    const model = models.get(row.model_id);
    const variant = variants.get(row.variant_id);
    const engine = engines.get(row.powertrain_id);
    return { ...row, make: makes.get(model?.make_id)?.name ?? '', model: model?.name ?? '',
      series: series.get(row.series_id)?.code ?? '', body: bodyType(variant?.body_style ?? ''),
      body_style: variant?.body_style ?? '', drive: variant?.drive_type ?? '', engine: engine?.display_name ?? '',
      displacement_cc: engine?.displacement_cc ?? 0,
      engine_codes: unique((engineCodes.get(row.powertrain_id) ?? []).map(code => compact(codes.get(code.engine_code_id)?.code)).filter(Boolean)),
      raw_engine_code: engineCode(engine?.raw_name),
      years: unique((years.get(row.application_id) ?? []).map(year => year.model_year)).sort((a, b) => a - b) };
  });
}

export function chassisMatches(make, sourceCodes, target) {
  const normalized = compact(target);
  return sourceCodes.some(code => code === normalized || (make === 'TOYOTA' && code.replace(/R$/, '') === normalized.replace(/R$/, '')));
}

function modelFamily(make, model) {
  const normalized = compact(model).replace(make === 'MAZDA' ? /^MAZDA/ : /^$/, '');
  for (const group of DEFAULT_POPULAR_VEHICLE_GROUPS) {
    if (group.aliases.some(([brand, alias]) => compact(brand) === compact(make)
      && compact(alias).replace(make === 'MAZDA' ? /^MAZDA/ : /^$/, '') === normalized)) return group.id;
  }
  return `${compact(make)}|${normalized}`;
}

export function buildApplicationIndex(applications) {
  const byMake = groupBy(applications, row => row.make);
  const byEngine = new Map();
  for (const app of applications) {
    for (const code of app.engine_codes) {
      const key = `${app.make}|${code}`;
      if (!byEngine.has(key)) byEngine.set(key, []);
      byEngine.get(key).push(app);
    }
  }
  return { byMake, byEngine };
}

function candidateChecks(source, app) {
  const issues = [];
  if (!app.years.includes(source.model_year)) issues.push('source_year_not_in_application');
  if (!chassisMatches(source.make, source.chassis, app.series)) issues.push('chassis_not_exact');
  if (app.engine_codes.length !== 1 || app.engine_codes[0] !== source.engine_code) issues.push('engine_not_exact');
  if (source.displacement_cc && app.displacement_cc && Math.abs(source.displacement_cc - app.displacement_cc) > 110) issues.push('displacement_conflict');
  if (source.body && app.body && source.body !== app.body) issues.push('body_conflict');
  const drive = /4WD|4X4|AWD/i.test(app.drive ?? '') ? 'awd' : /FWD/i.test(app.drive ?? '') ? 'fwd' : /RWD/i.test(app.drive ?? '') ? 'rwd' : '';
  if (source.drive && drive && source.drive !== drive) issues.push('drive_conflict');
  if (source.source_unverified) issues.push('source_unverified');
  if (source.raw_item_ambiguous) issues.push('raw_condition_conflict');
  if (!source.partmaster_vehicle_id) issues.push('raw_query_missing');
  return issues;
}

export function matchVehicle(source, index) {
  if (!source.engine_code) return { status: 'review', reason: 'missing_engine_code', matches: [], candidates: [] };
  const enginePeers = index.byEngine.get(`${source.make}|${source.engine_code}`) ?? [];
  const family = modelFamily(source.make, source.model);
  const exactFamily = enginePeers.filter(app => modelFamily(app.make, app.model) === family);
  const hardPeers = enginePeers.filter(app => chassisMatches(source.make, source.chassis, app.series));
  const pool = exactFamily.length ? exactFamily : unique(hardPeers.map(app => app.model_id)).length === 1 ? hardPeers : [];
  const checked = pool.map(app => ({ app, issues: candidateChecks(source, app) }));
  const matches = checked.filter(row => !row.issues.length).map(row => row.app);
  if (matches.length) return { status: 'mapped_source_year', reason: exactFamily.length ? 'make_model_engine_chassis_year_body' : 'unique_model_from_exact_engine_chassis_year_body',
    matches, candidates: [] };
  const candidates = checked.filter(row => row.app.years.includes(source.model_year) || chassisMatches(source.make, source.chassis, row.app.series));
  const reason = !enginePeers.length ? 'engine_not_in_catalog' : !pool.length ? 'model_or_chassis_unresolved' : unique(candidates.flatMap(row => row.issues)).join(';') || 'no_compatible_configuration';
  return { status: 'review', reason, matches: [], candidates };
}

export function buildProductIndex(data) {
  const products = new Map(data.products.filter(row => /^NOF\d+$/.test(row.sku) && row.active !== false).map(row => [row.id, row]));
  const references = new Map();
  for (const identifier of data.identifiers) {
    if (!products.has(identifier.product_variant_id) || identifier.identifier_type !== 'cross_reference') continue;
    if (compact(identifier.identifier_brand ?? identifier.metadata?.brand) !== 'RYCO') continue;
    if (['conflict', 'rejected'].includes(identifier.verification_status)) continue;
    const key = compact(identifier.normalized_value);
    if (!references.has(key)) references.set(key, new Set());
    references.get(key).add(identifier.product_variant_id);
  }
  return { products, references };
}

export function mapProduct(source, index) {
  if (source.product_type !== 'oil_filter') return { status: 'reference_only', reason: 'no_active_nexauto_product_line', products: [] };
  if (source.reference_scheme !== 'ryco') return { status: 'supplier_reference_only', reason: 'no_verified_cross_reference', products: [] };
  const products = [...(index.references.get(source.normalized_value) ?? [])].map(id => index.products.get(id));
  if (products.length === 1) {
    const conflicts = dimensionConflicts(source, products[0]);
    return { status: conflicts.length ? 'dimension_review' : 'mapped',
      reason: conflicts.length ? conflicts.join(';') : 'exact_ryco_identifier', products };
  }
  return { status: products.length ? 'multi_candidate' : 'product_missing', reason: products.length ? 'shared_ryco_reference_requires_dimensions' : 'reference_has_no_active_nexauto_sku', products };
}

export function completeProductionYears(source) {
  if (!source.production_from) return [source.model_year].filter(Boolean);
  const parse = value => {
    const parts = value.split('/').map(Number);
    return parts.length === 2 ? { month: parts[0], year: parts[1] } : { month: null, year: parts[0] };
  };
  const start = parse(source.production_from);
  const end = source.production_to ? parse(source.production_to) : { year: 2026, month: 10 };
  const first = start.year + (start.month && start.month > 1 ? 1 : 0);
  const last = end.year - (end.month && end.month < 12 ? 1 : 0);
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => first + index);
}

export function fitmentReadiness(source, app) {
  const issues = [];
  if (!app.years.every(year => completeProductionYears(source).includes(year))) issues.push('application_years_exceed_source_evidence');
  if (!source.production_from) issues.push('single_configuration_sample_only');
  if (source.transmission && source.transmission !== 'either') issues.push('transmission_not_stored_in_target_application');
  if (source.fitment_condition || /suits.*housing|where.*required|vin|from|up to/i.test(source.title)) issues.push('source_condition_requires_review');
  if (source.body_evidence !== 'query_description') issues.push('selected_body_not_verified');
  return issues;
}
