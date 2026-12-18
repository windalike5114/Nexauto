import { DEFAULT_POPULAR_VEHICLE_GROUPS, buildPopularAliasIndex, popularGroupMatchesApplication } from './popular-vehicle-models.mjs';
import { canonicalModelKey } from './wipertech-direct-matcher.mjs';

function metric(apps, covered) {
  const cells = new Map();
  let coveredYears = 0;
  for (const app of apps) {
    for (const year of app.years.filter(value => value >= 2000 && value <= 2026)) {
      if (!cells.has(year)) cells.set(year, []);
      cells.get(year).push(covered.has(app.application_id));
      if (covered.has(app.application_id)) coveredYears++;
    }
  }
  return { applications: apps.length, covered_applications: apps.filter(app => covered.has(app.application_id)).length,
    application_years: [...cells.values()].reduce((sum, values) => sum + values.length, 0),
    covered_application_years: coveredYears, model_years: cells.size,
    model_year_any: [...cells.values()].filter(values => values.some(Boolean)).length,
    model_year_full: [...cells.values()].filter(values => values.every(Boolean)).length };
}

function baselineSets(data, type) {
  const productIds = new Set(type === 'oil_filter' ? data.products.filter(row => /^NOF\d+$/.test(row.sku)
    && row.active !== false && row.stock > 0 && row.price > 0).map(row => row.id) : []);
  const products = new Set(data.fitments.filter(row => row.fitment_status === 'published' && productIds.has(row.product_variant_id)).map(row => row.application_id));
  const referenceIds = new Set(data.references.filter(row => row.product_type === type).map(row => row.id));
  const references = data.referenceFits.filter(row => row.fitment_status === 'published' && referenceIds.has(row.part_reference_id)).map(row => row.application_id);
  return { product: products, knowledge: new Set([...products, ...references]) };
}

export function coverageReport(applications, data, safeReferences, safeProducts) {
  const aliases = buildPopularAliasIndex(DEFAULT_POPULAR_VEHICLE_GROUPS);
  const scoped = new Map(DEFAULT_POPULAR_VEHICLE_GROUPS.map(group => [group.id, []]));
  for (const app of applications) {
    const group = aliases.get(canonicalModelKey(app.make, app.model));
    if (group && popularGroupMatchesApplication(group, app) && app.years.some(year => year >= 2000 && year <= 2026)) scoped.get(group.id).push(app);
  }
  const result = [];
  for (const type of ['oil_filter', 'air_filter', 'cabin_filter', 'fuel_filter', 'transmission_filter', 'filter_service_kit', 'fuel_water_separator_filter']) {
    const before = baselineSets(data, type);
    const product = new Set([...before.product, ...safeProducts.filter(row => row.product_type === type).map(row => row.application_id)]);
    const knowledge = new Set([...before.knowledge, ...safeReferences.filter(row => row.product_type === type).map(row => row.application_id), ...product]);
    for (const group of DEFAULT_POPULAR_VEHICLE_GROUPS) {
      const apps = scoped.get(group.id);
      const current = metric(apps, before.knowledge);
      const projected = metric(apps, knowledge);
      result.push({ group_id: group.id, group: group.label, product_type: type,
        baseline_product: metric(apps, before.product), projected_product: metric(apps, product),
        baseline_knowledge: current, projected_knowledge: projected,
        projected_knowledge_gain_application_years: projected.covered_application_years - current.covered_application_years,
        projected_knowledge_pp: current.application_years ? (projected.covered_application_years - current.covered_application_years) / current.application_years * 100 : 0 });
    }
  }
  return { years: [2000, 2026], scope: 'DEFAULT_POPULAR_VEHICLE_GROUPS', groups: DEFAULT_POPULAR_VEHICLE_GROUPS.length,
    snapshot_at: data.completed_at, applied: false, per_group: result };
}
