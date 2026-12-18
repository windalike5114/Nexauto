import test from 'node:test';
import assert from 'node:assert/strict';
import { generationContext, inclusiveGenerationYears, matchGeneration } from '../scripts/catalog/partmaster-generation-identity.mjs';
import { generationConditions } from '../scripts/catalog/partmaster-generation-conditions.mjs';
import { planAllModelGenerations } from '../scripts/catalog/partmaster-generation-plan.mjs';
import { linkGenerationProducts } from '../scripts/catalog/partmaster-generation-products.mjs';

function fixture() {
  return { completed_at: '2026-10-30T00:00:00Z', makes: [{ make_id: 'mk', name: 'TOYOTA' }],
    models: [{ model_id: 'md', make_id: 'mk', name: 'AQUA' }],
    series: [{ series_id: 's1', code: 'NHP10' }, { series_id: 's2', code: 'MXPK10' }],
    variants: [{ variant_id: 'v', body_style: 'Hatchback', drive_type: 'FWD' }],
    engines: [{ powertrain_id: 'pt', displacement_cc: 1500, display_name: '1.5L 1NZ-FXE' }],
    engineCodes: [{ engine_code_id: 'ec', code: '1NZ-FXE' }],
    powertrainEngineCodes: [{ powertrain_id: 'pt', engine_code_id: 'ec' }],
    applications: [{ application_id: 'app', model_id: 'md', series_id: 's1', variant_id: 'v', powertrain_id: 'pt', status: 'active' }],
    years: Array.from({ length: 11 }, (_, index) => ({ application_id: 'app', model_year: 2011 + index })),
    products: [], references: [], referenceLinks: [], identifiers: [], fitments: [], referenceFits: [] };
}

function source() {
  return { source_row_id: 'pm-1', make: 'TOYOTA', model: 'AQUA', chassis: ['NHP10'], model_year: 2013,
    engine_code: '1NZFXE', displacement_cc: 1500, body: 'hatch', body_evidence: 'query_description',
    product_type: 'oil_filter', reference_scheme: 'ryco', normalized_value: 'Z386',
    production_from: '', production_to: '', fitment_condition: '', source_dimensions: '', title: 'OIL FILTER' };
}

test('every matching generation expands before and after its sampled year without needing an SKU', () => {
  const data = fixture();
  const before = structuredClone(data);
  const row = source();
  const plan = planAllModelGenerations([row], data);
  assert.deepEqual(plan.candidates[0].years, Array.from({ length: 11 }, (_, i) => 2011 + i));
  assert.deepEqual(plan.candidates[0].observed_years, [2013]);
  assert.equal(plan.candidates[0].inferred_years.length, 10);
  assert.equal(plan.candidates[0].status, 'generation_candidate');
  assert.equal(linkGenerationProducts(plan, data)[0].reason, 'no_established_nexauto_product_cross_reference');
  assert.deepEqual(data, before);
  assert.deepEqual(row, source());
});

test('production month boundaries retain the valid generation calendar years', () => {
  const context = generationContext(fixture());
  const row = { ...source(), production_from: '12/2011', production_to: '07/2021' };
  assert.deepEqual(inclusiveGenerationYears(row, context.applications), context.applications[0].years);
  const plan = planAllModelGenerations([row], fixture());
  assert.equal(plan.candidates[0].full_application_scope, true);
});

test('the same exact chassis and engine can cover different market model names', () => {
  const data = fixture();
  data.models.push({ model_id: 'other-market', make_id: 'mk', name: 'PRIUS C' });
  data.applications.push({ ...data.applications[0], application_id: 'other-app', model_id: 'other-market' });
  data.years.push(...data.years.map(row => ({ ...row, application_id: 'other-app' })));
  const plan = planAllModelGenerations([source()], data);
  assert.equal(plan.candidates.length, 2);
  assert(plan.candidates.every(row => row.full_application_scope));
});

test('known fitment date changes split years even when generation identity stays constant', () => {
  const app = generationContext(fixture()).applications[0];
  const scoped = generationConditions({ ...source(), fitment_condition: '07/2013 -->' }, app, app.years);
  assert.deepEqual(scoped.years, [2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021]);
  assert(scoped.transition_years.includes(2013));
});

test('the same engine cannot jump to another generation and a different engine cannot enter', () => {
  const context = generationContext(fixture());
  assert.equal(matchGeneration({ ...source(), chassis: ['MXPK10'] }, context).matches.length, 0);
  assert.equal(matchGeneration({ ...source(), engine_code: 'M15AFXE' }, context).matches.length, 0);
  assert.equal(matchGeneration({ ...source(), displacement_cc: 2500 }, context).matches.length, 0);
});

test('a unique catalogue identity is preserved as an inference requiring identity review', () => {
  const row = { ...source(), chassis: [], body_evidence: 'fleet_body' };
  const plan = planAllModelGenerations([row], fixture());
  assert.equal(plan.candidates.length, 1);
  assert(plan.candidates[0].issues.includes('generation_identity_inferred'));
  assert.equal(plan.candidates[0].status, 'review');
});

test('unknown generation bounds keep the source sample rather than invent a time range', () => {
  const data = fixture();
  data.applications = [];
  const plan = planAllModelGenerations([source()], data);
  assert.deepEqual(plan.facts[0].generation_years, [2013]);
  assert.equal(plan.facts[0].source_fact_retained, true);
  assert.equal(plan.candidates.length, 0);
});

test('oil may ignore body variation, while air preserves the intake/body review', () => {
  const row = { ...source(), body: 'sedan' };
  assert.equal(planAllModelGenerations([row], fixture()).candidates[0].status, 'generation_candidate');
  const air = planAllModelGenerations([{ ...row, product_type: 'air_filter' }], fixture());
  assert(air.candidates[0].issues.includes('air_body_or_intake_configuration_review'));
});

test('all oil and air brands remain knowledge facts; other product lines are excluded', () => {
  const rows = ['ryco', 'partmaster_oeplus', 'partmaster_ntk', 'partmaster_qh'].map((scheme, i) => ({ ...source(),
    source_row_id: `pm-${i}`, reference_scheme: scheme }));
  rows.push({ ...source(), source_row_id: 'air', product_type: 'air_filter' });
  rows.push({ ...source(), source_row_id: 'cabin', product_type: 'cabin_filter' });
  const plan = planAllModelGenerations(rows, fixture());
  assert.equal(plan.facts.length, 5);
  assert.equal(plan.candidates.length, 5);
  assert(plan.candidates.every(row => ['oil_filter', 'air_filter'].includes(row.product_type)));
});

test('a known same-generation reference change prevents universal propagation', () => {
  const context = generationContext(fixture());
  const legacy = [{ product_type: 'oil_filter', make: 'TOYOTA', family: context.applications[0].family,
    engine_codes: ['1NZFXE'], series: ['NHP10'], reference: 'R999P', years: [2018] }];
  const otherBrand = { ...source(), source_row_id: 'other-brand', reference_scheme: 'partmaster_oeplus', normalized_value: 'PMO1' };
  const plan = planAllModelGenerations([source(), otherBrand], fixture(), { legacyEvidence: legacy });
  assert.equal(plan.candidates.length, 2);
  assert(plan.candidates.every(row => row.issues.includes('known_same_generation_reference_change_requires_split')));
});

test('an explicit manufacturer construction resolution applies only to its exact generation and engine', () => {
  const app = generationContext(fixture()).applications[0];
  const resolution = { id: 'manufacturer', product_type: 'oil_filter', make: 'TOYOTA', models: ['AQUA'],
    series: ['NHP10'], engine_code: '1NZFXE', allowed_references: ['Z386'] };
  const row = { ...source(), fitment_condition: 'Please Use where A Spin-on Filter Is Required' };
  assert.equal(generationConditions(row, app, app.years, [resolution]).reasons.length, 0);
  assert(generationConditions({ ...row, normalized_value: 'R2620P' }, app, app.years, [resolution])
    .reasons.includes('manufacturer_construction_conflict'));
  assert(generationConditions(row, { ...app, series: 'MXPK10' }, app.years, [resolution])
    .reasons.includes('construction_branch_requires_resolution'));
});
