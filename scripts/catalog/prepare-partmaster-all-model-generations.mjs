import fs from 'node:fs';
import path from 'node:path';
import { digest, groupBy, unique } from './partmaster-filter-source.mjs';
import { prepareSource } from './expand-ryco-filter-knowledge-20261025.mjs';
import { oilFamily } from './partmaster-oil-evidence.mjs';
import { generationContext } from './partmaster-generation-identity.mjs';
import { planAllModelGenerations } from './partmaster-generation-plan.mjs';
import { linkGenerationProducts, reviewPublishedGenerationConflicts } from './partmaster-generation-products.mjs';
import { coverageReport } from './partmaster-filter-coverage.mjs';
import { csv } from './prepare-partmaster-filters.mjs';

export function legacyEvidence(source, data) {
  const apps = generationContext(data).applications;
  return prepareSource(source, apps).map(row => ({ product_type: row.type, make: row.make,
    family: oilFamily(row.make, row.model), engine_codes: row.resolvedCodes ?? [row.engineCode],
    series: row.seriesTokens, body: row.body, reference: row.reference, blocked: row.inferred,
    years: Array.from({ length: Math.max(0, row.to - row.from + 1) }, (_, index) => row.from + index) }));
}

function count(rows, field) {
  return Object.fromEntries([...groupBy(rows, row => row[field])].map(([key, values]) => [key, values.length]));
}

function summary(plan, productLinks) {
  return { policy: plan.policy, generated_at: plan.generated_at, snapshot_at: plan.snapshot_at, applied: false,
    product_types: ['oil_filter', 'air_filter'], makes: unique(plan.facts.map(row => row.make)).length,
    source_vehicles: plan.vehicles.length, source_rows: plan.facts.length, source_rows_by_type: count(plan.facts, 'product_type'),
    source_vehicles_matched: plan.vehicles.filter(row => row.application_ids.length).length,
    source_vehicles_review: plan.vehicles.filter(row => !row.application_ids.length || row.issues.length).length,
    applications: unique(plan.candidates.map(row => row.application_id)).length,
    application_reference_rows: plan.candidates.length, application_reference_status: count(plan.candidates, 'status'),
    candidate_application_years: new Set(plan.candidates.filter(row => row.status === 'generation_candidate')
      .flatMap(row => row.years.map(year => `${row.application_id}|${row.product_type}|${year}`))).size,
    candidate_by_type: count(plan.candidates.filter(row => row.status === 'generation_candidate'), 'product_type'),
    review_reasons: count(plan.candidates.flatMap(row => row.issues.map(reason => ({ reason }))), 'reason'),
    product_links: count(productLinks, 'status') };
}

function displayCandidates(rows) {
  return rows.map(row => ({ application_id: row.application_id, 类型: row.product_type, 品牌: row.make,
    车型: row.model, 底盘: row.series, 发动机: row.engine, 车身: row.body,
    参考体系: row.reference_scheme, 参考号: row.reference, 采样年份: row.observed_years,
    同代扩展年份: row.inferred_years, 有效年份: row.years, 覆盖原配置全部年份: row.full_application_scope,
    状态: row.status, 待核原因: row.issues, 匹配依据: row.identity_methods, 来源证据ID: row.proof_ids }));
}

export function writeGenerationReport(output, plan, data) {
  fs.mkdirSync(output, { recursive: true });
  const write = (name, value) => fs.writeFileSync(path.join(output, name), JSON.stringify(value, null, 2));
  const conflicts = reviewPublishedGenerationConflicts(plan, data);
  const products = linkGenerationProducts(plan, data);
  const candidateRefs = plan.candidates.filter(row => row.status === 'generation_candidate' && row.full_application_scope);
  const coverageData = { ...data, referenceFits: data.referenceFits.filter(row => row.metadata?.selection_mode !== 'conditional_one_of') };
  const coverage = coverageReport(plan.applications, coverageData, candidateRefs,
    products.filter(row => row.status === 'generation_product_candidate'));
  write('coverage-before-inference-scenario.json', { ...coverage, scenario: 'generation_inference_candidates_accepted',
    per_group: coverage.per_group.filter(row => ['oil_filter', 'air_filter'].includes(row.product_type)) });
  write('summary.json', summary(plan, products));
  write('filter-construction-conflicts.json', plan.constructionConflicts ?? []);
  for (const [name, rows] of [['source-generation-facts', plan.facts], ['source-vehicle-generations', plan.vehicles],
    ['application-generation-evidence', plan.records], ['application-reference-generations', plan.candidates],
    ['product-linking', products], ['published-reference-conflicts', conflicts]]) write(`${name}.json`, rows);
  fs.writeFileSync(path.join(output, '机滤空滤全车型扩展.csv'), csv(displayCandidates(plan.candidates)));
  fs.writeFileSync(path.join(output, '源车型代际与年份.csv'), csv(plan.vehicles));
  fs.writeFileSync(path.join(output, '源适配事实与补全年份.csv'), csv(plan.facts));
  write('source-audit.json', { policy: plan.policy, source_hash: plan.source_hash, snapshot_hash: plan.snapshot_hash,
    source_rows_accounted: plan.facts.length, source_ids_hash: digest(plan.facts.map(row => row.source_row_id)),
    rule_files: fs.readdirSync('scripts/catalog').filter(name => /^partmaster-generation-.*\.(mjs|json)$/.test(name))
      .map(name => ({ path: `scripts/catalog/${name}`, hash: digest(fs.readFileSync(`scripts/catalog/${name}`, 'utf8')) })) });
  return summary(plan, products);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const output = path.resolve(process.argv[2] ?? 'outputs/partmaster-all-model-generation-20261030');
  const read = name => JSON.parse(fs.readFileSync(name, 'utf8'));
  const data = read(path.join(output, 'catalog-snapshot.json'));
  const options = { resolutions: read('scripts/catalog/partmaster-generation-resolutions.json'),
    identityEvidence: read('scripts/catalog/partmaster-oil-identity-evidence.json'),
    legacyEvidence: legacyEvidence(read('outputs/ryco-filter-import-20261025/source.json'), data) };
  const plan = planAllModelGenerations(read('outputs/partmaster-filters-20261030/normalized-filter-rows.json'), data, options);
  console.log(JSON.stringify(writeGenerationReport(output, plan, data), null, 2));
}
