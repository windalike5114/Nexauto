import test from 'node:test';
import assert from 'node:assert/strict';
import { sameGenerationChassis } from '../scripts/catalog/vehicle-chassis-identity.mjs';
import { matchGeneration } from '../scripts/catalog/partmaster-generation-identity.mjs';
import { enrichGenerationSourceEvidence } from '../scripts/catalog/partmaster-generation-source-evidence.mjs';
import { normalizeArchivedRawFilters } from '../scripts/catalog/partmaster-filter-source.mjs';
import { generationConditions } from '../scripts/catalog/partmaster-generation-conditions.mjs';

function context() {
  const app = { application_id: 'app', make: 'MAZDA', model: 'CX-5', family: 'requested-09', engine_codes: ['SHVPTS'],
    displacement_cc: 2200, series: 'KE2AW', years: [2012, 2013, 2014, 2015, 2016, 2017] };
  return { applications: [app], engines: new Map([['MAZDA|SHVPTS', [app]]]), resolveFamily: () => ({ family: app.family }) };
}

const source = () => ({ make: 'MAZDA', model: 'CX-5', chassis: ['KE', 'KE2'], engine_code: 'SHVPTS', displacement_cc: 2200,
  model_year: 2012, engine: '2.2L, DIE SH-VPTS I4', body: 'wagon', body_evidence: 'fleet_body' });

test('bounded chassis reuse keeps numeric generation identities distinct', () => {
  assert(sameGenerationChassis('KE2AW', 'KE2'));
  assert(sameGenerationChassis('DNT31', 'T31'));
  assert(sameGenerationChassis('ZN6', 'ZN6_'));
  assert(!sameGenerationChassis('NCP100', 'NCP10'));
  assert(!sameGenerationChassis('KF2P', 'KE2'));
});

test('a one-year sample mismatch retains the same physical generation without adding catalog years', () => {
  const data = context();
  const result = matchGeneration({ ...source(), model_year: 2018 }, data);
  assert.equal(result.method, 'adjacent_sample_year_same_generation');
  assert.deepEqual(result.matches[0].years, data.applications[0].years);
  assert.equal(matchGeneration({ ...source(), model_year: 2020 }, data).matches.length, 0);
  assert.equal(matchGeneration({ ...source(), chassis: ['KF'], model_year: 2018 }, data).matches.length, 0);
});

test('source parenthetical engine codes can resolve an otherwise unindexed H7 target', () => {
  const app = { application_id: 'h', make: 'HOLDEN', model: 'COMMODORE', family: 'requested-14', series: 'VE',
    engine_codes: ['H7'], displacement_cc: 3600, years: [2007] };
  const data = { engines: new Map([['HOLDEN|H7', [app]]]), resolveFamily: () => ({ family: app.family }) };
  const result = matchGeneration({ ...source(), make: 'HOLDEN', model: 'COMMODORE', chassis: ['VE'],
    model_year: 2007, engine_code: 'LY7', engine: '3.6L, PET LY7 (H7) V6', displacement_cc: 3600 }, data);
  assert.equal(result.matches[0].application_id, 'h');
});

test('multiple engine alternatives still need a deterministic fitment discriminator', () => {
  const data = context();
  data.applications[0].engine_codes.push('OTHER');
  assert.equal(matchGeneration(source(), data).matches.length, 0);
});

test('a detailed chassis bridge requires the same model family even with the same engine', () => {
  const data = context();
  data.applications[0].model = '6';
  data.applications[0].family = 'fleet-052';
  assert.equal(matchGeneration(source(), data).matches.length, 0);
});

test('an exact-year target does not discard an adjacent-year same-generation body', () => {
  const data = context();
  const next = { ...data.applications[0], application_id: 'next', years: [2013, 2014] };
  data.engines.get('MAZDA|SHVPTS').push(next);
  assert.equal(matchGeneration({ ...source(), chassis: ['KE2AW'] }, data).matches.length, 2);
});

test('an exact generic chassis match does not discard detailed same-generation applications', () => {
  const data = context();
  const generic = { ...data.applications[0], application_id: 'generic', series: 'KE' };
  data.engines.get('MAZDA|SHVPTS').push(generic);
  const matches = matchGeneration(source(), data).matches.map(app => app.application_id);
  assert.deepEqual(new Set(matches), new Set(['generic', 'app']));
  assert.equal(matches.length, new Set(matches).size);
  data.applications[0].family = 'other';
  assert.deepEqual(matchGeneration(source(), data).matches.map(app => app.application_id), ['generic']);
});

test('manufacturer body corrections require the exact vehicle and original workbook body', () => {
  const aqua = { ...source(), make: 'TOYOTA', model: 'AQUA', chassis: ['NHP10'], engine_code: '1NZFXE',
    body: 'sedan', body_original: 'HATCHBACK' };
  const rule = { id: 'aqua', make: 'TOYOTA', models: ['AQUA'], chassis: ['NHP10'], engine_code: '1NZFXE',
    original_body: 'hatch', body: 'hatch', source_url: 'manufacturer' };
  const result = enrichGenerationSourceEvidence([aqua], [], [], [rule])[0];
  assert.equal(result.body, 'hatch');
  assert.equal(result.body_before_resolution, 'sedan');
  assert.equal(result.body_resolution_id, 'aqua');
  assert.equal(enrichGenerationSourceEvidence([{ ...aqua, chassis: ['MXPK11'] }], [], [], [rule])[0].body, 'sedan');
  assert.equal(enrichGenerationSourceEvidence([{ ...aqua, body_original: 'SEDAN' }], [], [], [rule])[0].body, 'sedan');
});

test('the manufacturer-confirmed NHP10 construction applies to a catalog Prius alias without leaking to ZVW30', () => {
  const app = { make: 'TOYOTA', model: 'PRIUS', series: 'NHP10', engine_codes: ['1NZFXE'] };
  const rule = { id: 'nhp10', product_type: 'oil_filter', make: 'TOYOTA', models: ['PRIUS'],
    series: ['NHP10'], engine_code: '1NZFXE', allowed_references: ['Z386'] };
  const fact = { ...source(), make: 'TOYOTA', product_type: 'oil_filter', normalized_value: 'R2620P',
    fitment_condition: 'Please Use where A Cartridge Filter Is Required' };
  assert(generationConditions(fact, app, [2013], [rule]).reasons.includes('manufacturer_construction_conflict'));
  assert.deepEqual(generationConditions({ ...fact, normalized_value: 'Z386', fitment_condition: 'Spin On' }, app, [2013], [rule]).reasons, []);
  assert(generationConditions(fact, { ...app, series: 'ZVW30' }, [2013], [rule]).reasons.includes('construction_branch_requires_resolution'));
});

test('multiple Partmaster configurations can establish one generation and body by consensus', () => {
  const details = ['KE2AW', 'KE2FW'].map(code => ({ Make: 'MAZDA', Engine: '2.2L SH-VPTS I4', SeriesChassis: `KE - ${code}`,
    Body: '4 Door SUV Compact', VehicleId: code, VehicleLongDescription: `MAZDA CX-5 Auto KE ${code} 02/2012~03/2017 4 Door SUV Compact` }));
  const replays = [{ query: { make: 'MAZDA', model: 'CX-5', year: '2012' }, details }];
  const result = enrichGenerationSourceEvidence([source()], replays, [])[0];
  assert.equal(result.body, 'suv');
  assert.equal(result.production_from, '02/2012');
  assert(result.chassis.includes('KE2FW'));
  assert.equal(source().body, 'wagon');
  details[1].VehicleLongDescription = 'MAZDA CX-5 Auto KF KF2P 02/2017~ 4 Door SUV Compact';
  assert.equal(enrichGenerationSourceEvidence([source()], replays, [])[0].body, 'wagon');
});

test('vehicle-only workbook rows contribute identity evidence, never an invented part number', () => {
  const selector = { ...source(), source_row_id: 'vehicle-proof', body: 'suv' };
  const result = enrichGenerationSourceEvidence([source()], [], [selector])[0];
  assert.equal(result.body, 'suv');
  assert.deepEqual(result.identity_selector_proof_ids, ['vehicle-proof']);
  assert.equal(result.reference_value, undefined);
});

test('raw archive recovery follows category headings and excludes accessory categories', () => {
  const raw = [{ file: 'raw.json', record: 1, document_brand: 'MAZDA', vehicle: {
    brand_en: 'MAZDA', model: 'CX-5', engine: '2.2L, DIE SH-VPTS I4', year: '2012', chassis: 'KE', body: 'SUV' },
    items: [{ Partid: '0', Partno: 'Oil Filter' }, { Partid: '1', Partno: 'Z1035', item_number: 2, ManufacturerCode: 'RYCO', PartDescription: 'OIL FILTER' },
      { Partid: '0', Partno: 'Filter Removal Cup' }, { Partid: '2', Partno: 'TOOL', item_number: 4 }] }];
  const result = normalizeArchivedRawFilters(raw, []);
  assert.equal(result.length, 1);
  assert.equal(result[0].reference_value, 'Z1035');
  assert.equal(result[0].product_type, 'oil_filter');
});
