import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { planPartmasterOilExpansion } from './partmaster-oil-expansion-plan.mjs';
import { coverageReport } from './partmaster-filter-coverage.mjs';
import { csv } from './prepare-partmaster-filters.mjs';
import { groupBy, unique } from './partmaster-filter-source.mjs';
import { expansionCoverage } from './partmaster-oil-expansion-coverage.mjs';
import { compactResearchQueue, expansionPriority } from './partmaster-oil-expansion-priority.mjs';

function aggregateMetric(rows, field) {
  const keys = ['applications', 'covered_applications', 'application_years', 'covered_application_years',
    'model_years', 'model_year_any', 'model_year_full'];
  const result = Object.fromEntries(keys.map(key => [key, rows.reduce((total, row) => total + row[field][key], 0)]));
  result.ay_percent = result.application_years ? result.covered_application_years / result.application_years * 100 : 0;
  return result;
}

function reportCoverage(plan, data) {
  const coverage = coverageReport(plan.applications, data, plan.safeReferences, plan.safeProducts);
  const groups = coverage.per_group.filter(row => row.product_type === 'oil_filter');
  const fields = ['baseline_product', 'projected_product', 'baseline_knowledge', 'projected_knowledge'];
  const totals = expansionCoverage(plan, data);
  return { scope: 'DEFAULT_POPULAR_VEHICLE_GROUPS', years: [2000, 2026], snapshot_at: data.completed_at,
    applied: false, core103: Object.fromEntries(fields.map(field => [field, aggregateMetric(groups, field)])),
    scopes: totals.scopes, per_group: groups };
}

function summarize(plan, coverage) {
  const counts = rows => Object.fromEntries([...groupBy(rows, row => row.reason ?? row.blocked ?? 'accepted')]
    .map(([reason, grouped]) => [reason, grouped.length]));
  return { policy: plan.policy, generated_at: plan.generated_at, snapshot_at: plan.snapshot_at, applied: false,
    partmaster_ryco_source_rows: plan.partmasterEvidence.length,
    candidate_applications_examined: plan.targets.length,
    safe_reference_relationships: plan.safeReferences.length,
    safe_reference_applications: unique(plan.safeReferences.map(row => row.application_id)).length,
    safe_product_relationships: plan.safeProducts.length,
    safe_product_applications: unique(plan.safeProducts.map(row => row.application_id)).length,
    review_applications: plan.review.length, catalogue_identity_review: plan.catalogReview.length,
    existing_published_conflicts: plan.conflicts.length,
    product_review: counts(plan.productReview), source_blockers: counts(plan.partmasterEvidence),
    scopes: coverage.scopes, core103: coverage.core103 };
}

function writeReport(output, plan, data) {
  const write = (name, value) => fs.writeFileSync(path.join(output, name), JSON.stringify(value, null, 2));
  const writeCsv = (name, rows) => fs.writeFileSync(path.join(output, name), csv(rows));
  const coverage = reportCoverage(plan, data);
  write('summary.json', summarize(plan, coverage));
  write('coverage-before-projected.json', coverage);
  write('evidence-ledger.json', plan.evidence);
  write('source-audit.json', { policy: plan.policy, source_hash: plan.source_hash, snapshot_hash: plan.snapshot_hash,
    secondary_hash: plan.secondary_hash, partmaster: plan.partmasterEvidence, applied: false,
    rule_files: fs.readdirSync('scripts/catalog').filter(name => /^partmaster-oil-.*\.(mjs|json)$/.test(name))
      .map(name => ({ file: `scripts/catalog/${name}`, sha256: crypto.createHash('sha256')
        .update(fs.readFileSync(`scripts/catalog/${name}`)).digest('hex') })) });
  const baseline = expansionCoverage(plan, data).baseline;
  write('missing-knowledge-review.json', plan.review.filter(row => !baseline.knowledge.has(row.application_id)));
  write('research-queue.json', compactResearchQueue(plan, data));
  write('priority.json', expansionPriority(coverage));
  write('catalog-correction-review.json', plan.partmasterEvidence.filter(row => row.family_rule === 'source_family_unresolved'));
  write('manufacturer-identity-conflicts.json', plan.catalogReview);
  write('products-to-create-review.json', plan.productReview.filter(row => row.reason === 'product_missing'));
  write('multiple-product-candidates.json', plan.productReview.filter(row => row.reason === 'multi_candidate'));
  for (const [name, rows] of [['safe-reference-fitments', plan.safeReferences], ['safe-product-fitments', plan.safeProducts],
    ['product-review', plan.productReview], ['application-review', plan.review], ['published-conflicts', plan.conflicts]]) {
    write(`${name}.json`, rows);
    writeCsv(`${name}.csv`, rows);
  }
  writeCsv('per-popular-group-coverage.csv', coverage.per_group);
  return summarize(plan, coverage);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const output = path.resolve(process.argv[2] ?? 'outputs/partmaster-oil-expansion-20261030');
  const read = name => JSON.parse(fs.readFileSync(name, 'utf8'));
  const data = read(path.join(output, 'catalog-snapshot.json'));
  const partmaster = read('outputs/partmaster-filters-20261030/normalized-filter-rows.json');
  const ryco = read('outputs/ryco-filter-import-20261025/source.json');
  const secondary = read('outputs/filter-year-expansion-20261025/secondary-source.json');
  const identity = read('scripts/catalog/partmaster-oil-identity-evidence.json');
  const plan = planPartmasterOilExpansion(partmaster, ryco, data, secondary, identity);
  console.log(JSON.stringify(writeReport(output, plan, data), null, 2));
}
