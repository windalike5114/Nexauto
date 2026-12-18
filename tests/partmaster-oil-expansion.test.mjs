import test from 'node:test';
import assert from 'node:assert/strict';
import { conditionScope, familyResolver, oilFamily, productionYears } from '../scripts/catalog/partmaster-oil-evidence.mjs';
import { decideOilExpansion, evidenceIndex } from '../scripts/catalog/partmaster-oil-expansion-rules.mjs';
import { corroborateOilYears } from '../scripts/catalog/partmaster-oil-year-corroboration.mjs';
import { planPartmasterOilExpansion } from '../scripts/catalog/partmaster-oil-expansion-plan.mjs';
import { expansionCoverage } from '../scripts/catalog/partmaster-oil-expansion-coverage.mjs';

const app = { application_id: 'app-1', make: 'TOYOTA', model: 'COROLLA', family: oilFamily('TOYOTA', 'COROLLA'),
  engine_codes: ['1ZZFE'], displacement_cc: 1800, series: 'B', body: 'sedan', drive: 'AWD', years: [2016, 2017] };
const evidence = { evidence_id: 'source-1', make: 'TOYOTA', family: app.family, engine_codes: ['1ZZFE'],
  displacement_cc: 1800, years: [2015, 2016, 2017, 2018], reference: 'Z1', blocked: null,
  config_key: 'config-A', series: ['A'], body: 'hatch', drive: 'fwd', precise_identity: true };

test('oil invariant can cover different chassis, bodies and drives while preserving exact engine and every year', () => {
  const index = evidenceIndex([evidence]);
  assert.equal(decideOilExpansion(app, index).safe, true);
  assert.equal(decideOilExpansion({ ...app, engine_codes: ['1NZFE'] }, index).safe, false);
  assert.equal(decideOilExpansion({ ...app, years: [2016, 2019] }, index).safe, false);
  assert.equal(decideOilExpansion({ ...app, engine_codes: ['1ZZFE', '1NZFE'] }, index).safe, false);
});

test('all observed configurations must share a reference; majority voting cannot publish', () => {
  const other = { ...evidence, evidence_id: 'source-2', config_key: 'config-C', reference: 'Z2' };
  const decision = decideOilExpansion(app, evidenceIndex([evidence, other]));
  assert.equal(decision.safe, false);
  assert.deepEqual(decision.conflict_years, [2016, 2017]);
});

test('an unmodelled housing branch cannot be discarded through an unrelated body filter', () => {
  const exact = { ...evidence, series: ['B'], body: 'sedan', drive: 'awd' };
  const blocked = { ...evidence, evidence_id: 'housing', config_key: 'unknown-housing',
    reference: 'Z2', blocked: 'stored_discriminator_required', precise_identity: false };
  assert.equal(decideOilExpansion(app, evidenceIndex([exact, blocked])).safe, false);
});

test('co-listed genuine alternative references remain independent', () => {
  const alternative = { ...evidence, evidence_id: 'source-syntec', reference: 'Z1ST' };
  assert.deepEqual(decideOilExpansion(app, evidenceIndex([evidence, alternative])).references, ['Z1', 'Z1ST']);
});

test('a reference changing across years cannot be replaced by the most frequent reference', () => {
  const before = { ...evidence, years: [2016] };
  const after = { ...evidence, evidence_id: 'after', years: [2017], reference: 'Z2' };
  const result = decideOilExpansion(app, evidenceIndex([before, after]));
  assert.equal(result.safe, false);
  assert.equal(result.reason, 'reference_changes_within_application');
});

test('source conditions distinguish product contents from VIN, serial, construction and actual transmission branches', () => {
  const row = { raw_file: 'raw.json', title: 'RYCO OIL FILTER', fitment_condition: 'Includes plastic drain plug' };
  assert.equal(conditionScope(row, [2016]).blocked, null);
  for (const condition of ['VIN: 1234 -->', 'Engine: 200036 -->', 'Suits UFI Housing', 'Cartridge Filter', 'Auto']) {
    assert(conditionScope({ ...row, fitment_condition: condition }, [2016]).blocked);
  }
  assert.equal(conditionScope({ ...row, title: 'RYCO OIL SUMP PLUG VW' }, [2016]).blocked, 'accessory_not_filter');
});

test('explicit date branches exclude unresolved transition months; open production ranges include current model year', () => {
  assert.deepEqual(productionYears({ production_from: '04/2015', production_to: '08/2018' }), [2016, 2017]);
  assert.deepEqual(productionYears({ production_from: '11/2024', production_to: '' }, 2026), [2025, 2026]);
  const row = { raw_file: 'raw.json', title: 'RYCO OIL FILTER', fitment_condition: '07/2013 -->' };
  assert.deepEqual(conditionScope(row, [2012, 2013, 2014, 2015]).years, [2014, 2015]);
});

test('a missing source engine or an ambiguous model family is never inferred from displacement', () => {
  const resolve = familyResolver([{ ...app, family: 'family-a' }, { ...app, family: 'family-b' }]);
  const result = resolve({ make: 'TOYOTA', model: 'Unknown', engine_code: '1ZZFE',
    chassis: ['B'], model_year: 2016, displacement_cc: 1800 });
  assert.equal(result.rule, 'source_family_unresolved');
  assert.equal(resolve({ make: 'TOYOTA', model: 'Unknown', engine_code: '', chassis: ['B'], model_year: 2016 }).rule, 'source_family_unresolved');
});

test('year corroboration requires at least two primary anchors and cannot overwrite an observed conflict', () => {
  const decision = { safe: false, missing_years: [2018], conflict_years: [], supported_years: [2016], partial_references: ['Z1'], evidence: [] };
  assert.equal(corroborateOilYears(app, decision, []).safe, false);
  assert.equal(corroborateOilYears(app, { ...decision, supported_years: [2016, 2017], conflict_years: [2017] }, []).safe, false);
});

test('independent year corroboration uses exact chassis, body, drive, engine and an explicit range', () => {
  const decision = { safe: false, missing_years: [2018], conflict_years: [], supported_years: [2016, 2017],
    partial_references: ['Z1'], evidence: ['primary'] };
  const secondary = { reference: 'Z1', conditional: false, families: [app.family], seriesTokens: ['B'],
    engineCodes: ['1ZZFE'], displacements: [1800], bodies: ['sedan'], drives: ['awd'],
    bounds: { from: 2015, to: 2018 }, cleaned_row: 2, workbook_rows: [3], raw: 'explicit 2015-2018' };
  const result = corroborateOilYears(app, decision, [secondary]);
  assert.equal(result.safe, true);
  assert.deepEqual(result.corroborated_years, [2018]);
  assert.equal(corroborateOilYears(app, decision, [{ ...secondary, bounds: { from: 2015, to: 2017 } }]).safe, false);
  assert.equal(corroborateOilYears(app, decision, [{ ...secondary, drives: ['fwd'] }]).safe, false);
  assert.equal(corroborateOilYears(app, decision, [{ ...secondary, engineCodes: ['2ZRFE'] }]).safe, false);
  assert.equal(corroborateOilYears(app, decision, [{ ...secondary, seriesTokens: ['B', 'C'] }]).safe, false);
  assert.equal(corroborateOilYears(app, decision, [{ ...secondary, engineCodes: ['1ZZFE', '2ZRFE'] }]).safe, false);
});

function snapshot() {
  return { completed_at: '2026-10-30T00:00:00Z', makes: [{ make_id: 'mk', name: 'TOYOTA' }],
    models: [{ model_id: 'md', make_id: 'mk', name: 'COROLLA' }],
    series: [{ series_id: 'A', code: 'A' }, { series_id: 'B', code: 'B' }],
    variants: [{ variant_id: 'vA', body_style: 'Hatchback', drive_type: 'FWD' }, { variant_id: 'vB', body_style: 'Sedan', drive_type: 'AWD' }],
    engines: [{ powertrain_id: 'pt', displacement_cc: 1800, display_name: '1.8L Petrol 1ZZ-FE' }],
    engineCodes: [{ engine_code_id: 'ec', code: '1ZZ-FE' }], powertrainEngineCodes: [{ powertrain_id: 'pt', engine_code_id: 'ec' }],
    applications: ['A', 'B'].map(key => ({ application_id: `app-${key}`, model_id: 'md', series_id: key,
      variant_id: `v${key}`, powertrain_id: 'pt', status: 'active' })),
    years: ['A', 'B'].flatMap(key => [2016, 2017].map(year => ({ application_id: `app-${key}`, model_year: year }))),
    products: [{ id: 'p1', sku: 'NOF1', active: true, stock: 1, price: 30, attributes: { filter_type: 'Spin-On', height_mm: 65, thread_size: '3/4″-16UNF' } }],
    references: [{ id: 'r1', product_type: 'oil_filter', reference_scheme: 'ryco', normalized_value: 'Z1' }],
    referenceLinks: [{ part_reference_id: 'r1', product_variant_id: 'p1', verification_status: 'verified', relation_type: 'exact_cross_reference' }],
    identifiers: [{ product_variant_id: 'p1', identifier_type: 'cross_reference', identifier_brand: 'Ryco', normalized_value: 'Z1' }],
    fitments: [], referenceFits: [] };
}

function sourceRow() {
  return { source_row_id: 'pm-1', make: 'TOYOTA', model: 'COROLLA', engine_code: '1ZZFE', displacement_cc: 1800,
    product_type: 'oil_filter', reference_scheme: 'ryco', normalized_value: 'Z1', model_year: 2016,
    chassis: ['A'], body: 'hatch', body_evidence: 'query_description', partmaster_vehicle_id: '123',
    production_from: '2015', production_to: '2018', transmission: 'auto', raw_file: 'raw.json',
    raw_record: 1, raw_items: [1], source_file: 'source.xlsx', source_sheet: 'Oil', source_row: 2,
    source_dimensions: 'H:66 TH:3/4x16UNF', fitment_condition: '', title: 'RYCO OIL FILTER (SPIN ON)' };
}

test('planner expands one source to several applications without mutating data or inventing products', () => {
  const data = snapshot();
  const before = structuredClone(data);
  const plan = planPartmasterOilExpansion([sourceRow()], { rows: [] }, data);
  assert.equal(plan.safeReferences.length, 2);
  assert.equal(plan.safeProducts.length, 2);
  assert(plan.safeProducts.every(row => row.product_rule === 'verified_existing_cross_reference'));
  assert(plan.safeProducts.every(row => row.catalog_dimension_differences.includes('height_mm:66!=65')));
  assert.deepEqual(data, before);
});

test('an unverified supplier cross reference cannot enter the safe product queue', () => {
  const data = snapshot();
  data.referenceLinks = [];
  const plan = planPartmasterOilExpansion([sourceRow()], { rows: [] }, data);
  assert.equal(plan.safeReferences.length, 2);
  assert.equal(plan.safeProducts.length, 0);
  assert(plan.productReview.every(row => row.reason === 'cross_reference_verification_needed'));
});

test('an existing out-of-stock SKU is classified as unavailable instead of a product to create', () => {
  const data = snapshot();
  data.products[0].stock = 0;
  const plan = planPartmasterOilExpansion([sourceRow()], { rows: [] }, data);
  assert.equal(plan.safeProducts.length, 0);
  assert(plan.productReview.every(row => row.reason === 'product_unavailable'));
});

test('critical thread mismatch blocks product linkage even with a verified reference link', () => {
  const row = { ...sourceRow(), source_dimensions: 'H:65 TH:M20x1.5' };
  const plan = planPartmasterOilExpansion([row], { rows: [] }, snapshot());
  assert.equal(plan.safeProducts.length, 0);
  assert(plan.productReview.every(row => row.reason === 'critical_specification_conflict'));
});

test('published conflicts and prior rejected products are preserved', () => {
  const data = snapshot();
  data.references.push({ id: 'r2', product_type: 'oil_filter', reference_scheme: 'ryco', normalized_value: 'Z2' });
  data.referenceFits.push({ application_id: 'app-A', part_reference_id: 'r2', fitment_status: 'published' });
  data.fitments.push({ application_id: 'app-B', product_variant_id: 'p1', position: 'engine', fitment_status: 'rejected' });
  const plan = planPartmasterOilExpansion([sourceRow()], { rows: [] }, data);
  assert.equal(plan.safeProducts.length, 0);
  assert(plan.conflicts.some(row => row.reason === 'existing_published_reference_disagrees'));
  assert(plan.conflicts.some(row => row.reason === 'existing_rejected_product_fitment'));
});

test('a single explicit sample year cannot be stretched into the entire target application', () => {
  const row = { ...sourceRow(), production_from: '', production_to: '' };
  const plan = planPartmasterOilExpansion([row], { rows: [] }, snapshot());
  assert.equal(plan.safeReferences.length, 0);
  assert(plan.review.every(row => row.missing_years.includes(2017)));
});

test('manufacturer identity conflicts enter review without changing catalogue years or denominator', () => {
  const data = snapshot();
  const before = structuredClone(data.years);
  const identity = [{ make: 'TOYOTA', series: 'A', engine_code: '1ZZFE', minimum_supported_year: 2017 }];
  const plan = planPartmasterOilExpansion([sourceRow()], { rows: [] }, data, { rows: [] }, identity);
  assert.equal(plan.catalogReview.length, 1);
  assert(plan.safeProducts.every(row => row.application_id !== 'app-A'));
  assert.deepEqual(data.years, before);
});

test('coverage counts applications and AY once despite several source references', () => {
  const data = snapshot();
  const plan = planPartmasterOilExpansion([sourceRow()], { rows: [] }, data);
  plan.safeReferences.push({ ...plan.safeReferences[0], reference: 'Z1ST' });
  const coverage = expansionCoverage(plan, data).scopes.core103;
  assert.equal(coverage.baseline_product.application_years, 4);
  assert.equal(coverage.projected_product.application_years, 4);
  assert.equal(coverage.projected_knowledge.covered_application_years, 4);
  assert.equal(coverage.projected_knowledge.covered_applications, 2);
});
