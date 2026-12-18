import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRycoV01Workbooks, workbookBody } from '../scripts/catalog/ryco-v01-source-adapter.mjs';
import { buildGenerationPublication, publicationId } from '../scripts/catalog/partmaster-generation-publication.mjs';
import { planAllModelGenerations } from '../scripts/catalog/partmaster-generation-plan.mjs';

function workbook() {
  const vehicle = { 行ID: 1, 品牌: 'NISSAN', 车型: 'NAVARA', 年份: 2013, 系列: 'D22, NP300', '排量(cc)': 2500,
    发动机说明: '2.5L, DIE YD25DDTI I4 Turbo', 车身说明: '2D C-C, 4WD, AT/MT', 机油滤芯号: 'Z445 / Z445ST' };
  return { manifest: { sha256: 'abc', source_code: 'TEST_SOURCE' }, vehicles: [{ values: vehicle }],
    rows: [{ file: 'V01nissan.xlsx', sheet: '2_拆开版', row: 2, values: { ...vehicle, 对应总目录行ID: 1,
      产品类别: 'Oil Filter', 件号: 'Z445', 产品说明: 'Oil Filter', 等级: '3/4-16-UNF-2B' } }] };
}

test('adapter validates directory links and separates thread specifications from fitment conditions', () => {
  const input = workbook();
  const original = structuredClone(input);
  const row = normalizeRycoV01Workbooks([input])[0];
  assert.equal(row.engine_code, 'YD25DDTI');
  assert.equal(row.source_dimensions, 'TH:3/4x16UNF');
  assert.equal(row.fitment_condition, '');
  assert.equal(row.source_condition, '3/4-16-UNF-2B');
  assert.equal(row.body, 'chassis');
  assert.deepEqual(row.chassis, ['D22', 'NP300']);
  assert.equal(row.source_unverified, false);
  assert.deepEqual(input, original);
});

test('a reference absent from the directory cannot be silently accepted', () => {
  const input = workbook();
  input.rows[0].values['件号'] = 'Z9999';
  const row = normalizeRycoV01Workbooks([input])[0];
  assert.equal(row.source_unverified, true);
  assert(row.source_alignment_issues.includes('reference_missing_from_vehicle_directory'));
});

test('body labels normalize by documented vehicle identity without treating every wagon as an SUV', () => {
  assert.equal(workbookBody('TOYOTA', 'COROLLA', '4D Liftb'), 'hatch');
  assert.equal(workbookBody('NISSAN', 'X-TRAIL', '4D Wagon'), 'suv');
  assert.equal(workbookBody('TOYOTA', 'COROLLA', '4D Wagon'), 'wagon');
});

test('source identities are namespaced and other product lines are excluded', () => {
  const input = workbook();
  input.rows.push({ ...input.rows[0], row: 3, values: { ...input.rows[0].values, 产品类别: 'Cabin Air Filter' } });
  assert.equal(normalizeRycoV01Workbooks([input]).length, 1);
  assert.notEqual(publicationId('source', 'SOURCE_A'), publicationId('source', 'SOURCE_B'));
  assert.equal(publicationId('source', 'SOURCE_A'), publicationId('source', 'SOURCE_A'));
});

test('publication cannot mix sources or accept a code that could escape an SQL literal', () => {
  const row = normalizeRycoV01Workbooks([workbook()])[0];
  const input = { facts: [row], candidates: [], products: [], originalRows: [], manifest: [],
    data: { references: [], schemes: [], referenceFits: [], fitments: [] } };
  assert.throws(() => buildGenerationPublication({ ...input, source: { code: 'OTHER_SOURCE' } }), /namespace/);
  assert.throws(() => buildGenerationPublication({ ...input, source: { code: "SOURCE';DROP" } }), /Invalid source code/);
});

test('a new workbook source owns its own batches and records while retaining the shared catalogue', () => {
  const book = workbook();
  const facts = normalizeRycoV01Workbooks([book]).map(row => ({ ...row, issues: [] }));
  const plan = buildGenerationPublication({ facts, candidates: [], products: [], originalRows: book.rows, manifest: [],
    source: { code: 'TEST_SOURCE', name: 'User workbook' }, data: { references: [], schemes: [], referenceFits: [], fitments: [] } });
  assert.equal(plan.tables.catalog_data_sources[0].code, 'TEST_SOURCE');
  assert.equal(plan.source_id, publicationId('source', 'TEST_SOURCE'));
  assert(plan.tables.catalog_import_batches.every(row => row.data_source_id === plan.source_id));
  assert.equal(plan.tables.catalog_part_references[0].metadata.source_code, 'TEST_SOURCE');
});

test('different gearbox or VIN descriptions cannot collapse into one configuration and hide conflicting references', () => {
  const book = workbook();
  const second = { ...book.vehicles[0].values, 行ID: 2, 车身说明: '2D C-C, 4WD, MT', 机油滤芯号: 'Z9999' };
  book.vehicles.push({ values: second });
  book.rows.push({ ...book.rows[0], row: 3, values: { ...second, 对应总目录行ID: 2,
    产品类别: 'Oil Filter', 件号: 'Z9999', 产品说明: 'Oil Filter' } });
  const rows = normalizeRycoV01Workbooks([book]);
  const data = { makes: [{ make_id: 'mk', name: 'NISSAN' }], models: [{ model_id: 'md', make_id: 'mk', name: 'NAVARA' }],
    series: [{ series_id: 's', code: 'D22' }], variants: [{ variant_id: 'v', body_style: 'Cab Chassis', drive_type: 'AWD' }],
    engines: [{ powertrain_id: 'pt', display_name: '2.5L YD25DDTI', displacement_cc: 2500 }],
    engineCodes: [{ engine_code_id: 'ec', code: 'YD25DDTI' }], powertrainEngineCodes: [{ powertrain_id: 'pt', engine_code_id: 'ec' }],
    applications: [{ application_id: 'app', model_id: 'md', series_id: 's', variant_id: 'v', powertrain_id: 'pt', status: 'active' }],
    years: [2012, 2013, 2014].map(model_year => ({ application_id: 'app', model_year })) };
  const plan = planAllModelGenerations(rows, data);
  assert.equal(plan.vehicles.length, 2);
  assert(plan.candidates.every(row => row.issues.includes('known_same_generation_reference_change_requires_split')));
});
