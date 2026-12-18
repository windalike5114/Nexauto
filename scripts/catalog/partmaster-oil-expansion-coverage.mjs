import { DEFAULT_POPULAR_VEHICLE_GROUPS, buildPopularAliasIndex, groupsForPopularScope, popularGroupMatchesApplication } from './popular-vehicle-models.mjs';
import { canonicalModelKey } from './wipertech-direct-matcher.mjs';
import { groupBy } from './partmaster-filter-source.mjs';

export function oilCoverageSets(data) {
  const variants = new Set(data.products.filter(row => /^NOF\d+$/.test(row.sku) && row.active
    && row.stock > 0 && Number(row.price) > 0).map(row => row.id));
  const product = new Set(data.fitments.filter(row => row.fitment_status === 'published'
    && variants.has(row.product_variant_id)).map(row => row.application_id));
  const references = new Set(data.references.filter(row => row.product_type === 'oil_filter').map(row => row.id));
  const knowledge = new Set([...product, ...data.referenceFits.filter(row => row.fitment_status === 'published'
    && references.has(row.part_reference_id) && row.metadata?.selection_mode !== 'conditional_one_of').map(row => row.application_id)]);
  return { product, knowledge };
}

function scopedApplications(apps, groups, allYears) {
  const aliases = groups ? buildPopularAliasIndex(groups) : null;
  return apps.flatMap(app => {
    const key = canonicalModelKey(app.make, app.model);
    const group = aliases?.get(key);
    if (aliases && (!group || !popularGroupMatchesApplication(group, app))) return [];
    const years = app.years.filter(year => allYears || (year >= 2000 && year <= 2026));
    return years.length ? [{ ...app, years, group_id: group?.id ?? key }] : [];
  });
}

function metric(apps, covered) {
  const cells = groupBy(apps.flatMap(app => app.years.map(year => ({ application_id: app.application_id,
    key: `${app.group_id}|${year}` }))), row => row.key);
  const ay = apps.reduce((sum, app) => sum + app.years.length, 0);
  const coveredAy = apps.filter(app => covered.has(app.application_id)).reduce((sum, app) => sum + app.years.length, 0);
  return { applications: apps.length, covered_applications: apps.filter(app => covered.has(app.application_id)).length,
    application_years: ay, covered_application_years: coveredAy,
    model_years: cells.size, model_year_any: [...cells.values()].filter(rows => rows.some(row => covered.has(row.application_id))).length,
    model_year_full: [...cells.values()].filter(rows => rows.every(row => covered.has(row.application_id))).length,
    ay_percent: ay ? coveredAy / ay * 100 : 0 };
}

export function expansionCoverage(plan, data) {
  const before = oilCoverageSets(data);
  const product = new Set([...before.product, ...plan.safeProducts.map(row => row.application_id)]);
  const knowledge = new Set([...before.knowledge, ...product, ...plan.safeReferences.map(row => row.application_id)]);
  const specs = [['core103', DEFAULT_POPULAR_VEHICLE_GROUPS, false],
    ['extended132', groupsForPopularScope('extended80'), false], ['all_2000_2026', null, false], ['all_years', null, true]];
  const scopes = Object.fromEntries(specs.map(([name, groups, allYears]) => {
    const apps = scopedApplications(plan.applications, groups, allYears);
    return [name, { baseline_product: metric(apps, before.product), projected_product: metric(apps, product),
      baseline_knowledge: metric(apps, before.knowledge), projected_knowledge: metric(apps, knowledge) }];
  }));
  return { scopes, baseline: before };
}
