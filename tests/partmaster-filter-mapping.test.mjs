import test from 'node:test';
import assert from 'node:assert/strict';
import { bodyType, canonicalMake, chassisTokens, classifyFilter, engineCode, longIdentity, normalizeSource } from '../scripts/catalog/partmaster-filter-source.mjs';
import { buildApplicationIndex, chassisMatches, completeProductionYears, fitmentReadiness, mapProduct, matchVehicle } from '../scripts/catalog/partmaster-filter-matching.mjs';
import { dimensionConflicts, normalizeThread } from '../scripts/catalog/partmaster-filter-dimensions.mjs';
import { csv, preparePartmaster } from '../scripts/catalog/prepare-partmaster-filters.mjs';
import { buildImportPackage } from '../scripts/catalog/partmaster-filter-package.mjs';

const source = { make: 'TOYOTA', model: 'COROLLA', model_year: 2015, chassis: ['ZRE182R'],
  engine_code: '2ZRFE', displacement_cc: 1800, body: 'hatch', identity_changes: [],
  partmaster_vehicle_id: '123', source_dimensions: '', title: 'RYCO OIL FILTER',
  product_type: 'oil_filter', reference_scheme: 'ryco', normalized_value: 'Z432' };
const application = { application_id: 'app-1', model_id: 'model-1', make: 'TOYOTA', model: 'COROLLA',
  series: 'ZRE182', engine_codes: ['2ZRFE'], displacement_cc: 1800, body: 'hatch', years: [2014, 2015] };

test('Partmaster make, chassis and engine identifiers normalize without cross-make leakage', () => {
  assert.equal(canonicalMake('奔驰MERCEDES'), 'MERCEDES-BENZ');
  assert.equal(canonicalMake('长城GWM'), 'GREAT WALL');
  assert.equal(canonicalMake('路虎LANDROVER'), 'LAND ROVER');
  assert.equal(engineCode('1.8L, PET 2ZR-FE I4'), '2ZRFE');
  assert.deepEqual(chassisTokens('NKE165R  -NKE165'), ['NKE165R', 'NKE165']);
  assert.equal(bodyType('SALOON'), 'sedan');
});

test('detailed query chassis, body and production dates are extracted separately from fleet metadata', () => {
  const identity = longIdentity('TOYOTA COROLLA FIELDER Auto(CVT) ZRE162R ZRE162 04/2012~08/2019 4 Door Wagon PETROL');
  assert.deepEqual(identity.chassis, ['ZRE162', 'ZRE162R']);
  assert.equal(identity.body, 'wagon');
  assert.equal(identity.production_from, '04/2012');
  assert.equal(identity.transmission, 'auto');
  assert.deepEqual(longIdentity('MAZDA AXELA HYBRID Auto(CVT) BY BYEFP 11/2013~05/2019 4 Door Sedan').chassis, ['BYEFP', 'BY']);
  assert.deepEqual(longIdentity('FORD FALCON Auto BA 2003~2007 4 Door Sedan').chassis, ['BA']);
});

test('removal tools and transmission pan gaskets cannot enter filter fitments', () => {
  assert.equal(classifyFilter('01', 'RYCO SUMP PLUG REMOVAL TOOL'), 'accessory');
  assert.equal(classifyFilter('05', 'TRANSMISSION PAN GASKET'), 'accessory');
  assert.equal(classifyFilter('05', 'A/TRANS FILTER KIT WITH GASKET'), 'transmission_filter');
  assert.equal(classifyFilter('01', 'OIL FILTER SUITS UFI HOUSING'), 'oil_filter');
});

test('exact engine, chassis, body and observed year are mandatory', () => {
  const index = buildApplicationIndex([application]);
  assert.equal(matchVehicle(source, index).status, 'mapped_source_year');
  for (const changed of [{ engine_code: '1NZFE' }, { model_year: 2025 }, { body: 'wagon' }, { chassis: ['NZE161'] }]) {
    assert.equal(matchVehicle({ ...source, ...changed }, index).status, 'review');
  }
  assert.equal(chassisMatches('FORD', ['ABCR'], 'ABC'), false);
  assert.equal(chassisMatches('TOYOTA', ['ABCR'], 'ABC'), true);
});

test('an application containing several engine codes remains review', () => {
  const index = buildApplicationIndex([{ ...application, engine_codes: ['2ZRFE', '2ZRFAE'] }]);
  assert.equal(matchVehicle(source, index).status, 'review');
});

test('matching the sample year never authorizes all application years', () => {
  const issues = fitmentReadiness(source, application);
  assert(issues.includes('application_years_exceed_source_evidence'));
  assert(issues.includes('single_configuration_sample_only'));
});

test('month boundaries and open production ranges cannot grant unsupported full years', () => {
  assert.deepEqual(completeProductionYears({ production_from: '04/2012', production_to: '08/2015' }), [2013, 2014]);
  const years = completeProductionYears({ production_from: '01/2024', production_to: '' });
  assert.deepEqual(years, [2024, 2025]);
});

test('transmission and fitment conditions remain actionable blockers', () => {
  const issues = fitmentReadiness({ ...source, production_from: '2010', production_to: '2020',
    body_evidence: 'query_description', transmission: 'auto', fitment_condition: 'UFI housing only' }, application);
  assert(issues.includes('transmission_not_stored_in_target_application'));
  assert(issues.includes('source_condition_requires_review'));
});

test('shared Ryco identifiers never select the first NexAuto SKU', () => {
  const products = new Map([['1', { id: '1', sku: 'NOF1' }], ['2', { id: '2', sku: 'NOF2' }]]);
  const index = { products, references: new Map([['Z432', new Set(['1', '2'])]]) };
  assert.equal(mapProduct(source, index).status, 'multi_candidate');
  assert.equal(mapProduct({ ...source, reference_scheme: 'partmaster_oeplus' }, index).status, 'supplier_reference_only');
  assert.equal(mapProduct({ ...source, product_type: 'air_filter' }, index).status, 'reference_only');
});

test('reference matches with conflicting dimensions require review', () => {
  const product = { id: '1', sku: 'NOF1', attributes: { height_mm: 90, thread_size: 'M20×1.5' } };
  const index = { products: new Map([['1', product]]), references: new Map([['Z432', new Set(['1'])]]) };
  assert.equal(mapProduct({ ...source, source_dimensions: 'H:89 TH:M20x1.5' }, index).status, 'dimension_review');
  assert.equal(mapProduct({ ...source, source_dimensions: 'H:90 TH:M20x1.5' }, index).status, 'mapped');
  assert.deepEqual(dimensionConflicts({ ...source, source_dimensions: 'H:90 TH:M20x1.5' }, product), []);
  assert.equal(normalizeThread('3/4″-16UNF'), normalizeThread('3/4x16UNF'));
});

test('raw query selected year and chassis replace fleet sample with a traceable correction', () => {
  const rows = [{ file: 'BMW.xlsx', sheet: '机油滤芯', row: 2, brand_key: '宝马BMW', kind: '01',
    values: { '品牌': '宝马', '车型': '320', '年份': '2013', '系列': 'F30', '发动机': '2.0L, PET M20B20V I6',
      '车身配置': 'SALOON', '件号': 'Z418', '滤芯标题': 'RYCO OIL FILTER' } }];
  const raw = [{ file: 'BMW.json', record: 1, document_brand: 'BMW', vehicle: { model: '320', engine: '2.0L, PET M20B20V I6',
    year: '2013', pick_year: '1983', vehicleId: '123', long: 'BMW 320 Manual E21 1979~1983 2 Door Sedan PETROL' },
    items: [{ Partno: 'Z418', Partid: '1', ManufacturerCode: 'RYCO', item_number: 1 }] }];
  const normalized = normalizeSource(rows, raw)[0];
  assert.equal(normalized.sample_year_original, 2013);
  assert.equal(normalized.model_year, 1983);
  assert.deepEqual(normalized.chassis, ['E21']);
  assert.equal(normalized.raw_record, 1);
  assert(normalized.identity_changes.includes('selected_vehicle_year_replaces_fleet_sample_year'));
});

test('empty source yields no products or projected coverage gains and does not mutate snapshot', () => {
  const snapshot = { makes: [], models: [], series: [], variants: [], engines: [], applications: [],
    years: [], engineCodes: [], powertrainEngineCodes: [], products: [], identifiers: [], references: [],
    referenceLinks: [], fitments: [], referenceFits: [], completed_at: '2026-10-30T00:00:00Z' };
  const before = structuredClone(snapshot);
  const plan = preparePartmaster([], [], snapshot);
  assert.equal(plan.safeProducts.length, 0);
  assert(plan.coverage.per_group.every(row => row.projected_knowledge_pp === 0));
  assert.deepEqual(snapshot, before);
});

test('CSV export retains Unicode, quotes, newlines and array identifiers', () => {
  const text = csv([{ source: '滤芯"一"\n二', ids: ['ap_1', 'ap_2'] }]);
  assert(text.startsWith('\uFEFF'));
  assert(text.includes('滤芯""一""\n二'));
  assert(text.includes('ap_2'));
});

test('NexAuto import package keeps year-scoped evidence in review and never creates sellable products', () => {
  const plan = { policy: 'test', snapshot_at: '2026-10-30', snapshot_hash: 'abc', rows: [],
    references: [{ key: 'oil_filter|ryco|Z432', product_type: 'oil_filter', reference_scheme: 'ryco',
      reference_brand: 'Ryco', normalized_value: 'Z432', reference_value: 'Z432', source_row_ids: [] }],
    mappedRows: [{ source_row_id: 'src-1', application_id: 'app-1', product_type: 'oil_filter', reference_key: 'oil_filter|ryco|Z432',
      model_year: 2015, application_years: [2014, 2015], source_file: 'test.xlsx', source_sheet: 'data', source_row: 2,
      blockers: ['application_years_exceed_source_evidence'], match_rule: 'exact' }] };
  const data = { lines: [{ code: 'oil_filter' }], schemes: [{ product_type: 'oil_filter', code: 'ryco' }] };
  const first = buildImportPackage(plan, data, [], []);
  const second = buildImportPackage(plan, data, [], []);
  assert.equal(first.mode, 'review_only');
  assert.equal(first.vehicle_catalog_part_reference_fitments[0].fitment_status, 'review');
  assert.equal(first.vehicle_catalog_part_reference_fitments[0].part_reference_id, second.vehicle_catalog_part_reference_fitments[0].part_reference_id);
  assert.deepEqual(first.vehicle_catalog_product_fitments, []);
  assert.deepEqual(first.catalog_part_reference_products, []);
});

test('drive details prevent a replayed 4WD source from mapping to FWD', () => {
  const index = buildApplicationIndex([{ ...application, drive: 'FWD' }]);
  assert.equal(matchVehicle({ ...source, drive: 'awd' }, index).status, 'review');
});
