import test from 'node:test';
import assert from 'node:assert/strict';
import { matchOgFrontConnector } from '../scripts/catalog/og-front-connector-matching.mjs';

const app = { make: 'Toyota', model: 'Aqua', series: 'NHP10', body_style: 'Hatchback', years: [2012, 2013, 2014] };
const row = (patch = {}) => ({ row: 2, modelKeys: ['toyota|aqua'], body: 'hatchback', chassis: '', from: 2012, to: 2014, connector: '2', ...patch });
test('uses OG codes for every year, independent of blade length', () => {
  assert.equal(matchOgFrontConnector(app, [row({ driver: 26 })]).code, '2');
});
test('does not extend year-only evidence past source range', () => {
  assert.equal(matchOgFrontConnector(app, [row({ to: 2013 })]).reason, 'incomplete_source_years');
});
test('exact chassis and compatible body permit existing application years', () => {
  assert.equal(matchOgFrontConnector(app, [row({ chassis: 'NHP10', from: 2013, to: 2013 })]).code, '2');
});
test('rejects code18, including mixed alternatives', () => {
  assert.equal(matchOgFrontConnector(app, [row({ connector: '18' })]).reason, 'excluded_type_18');
  assert.equal(matchOgFrontConnector(app, [row(), row({ row: 3, connector: '18' })]).reason, 'excluded_type_18');
});
test('does not merge different codes, chassis, bodies or model families', () => {
  assert.equal(matchOgFrontConnector(app, [row(), row({ row: 3, connector: '1' })]).reason, 'multiple_og_connector_types');
  for (const change of [{ chassis: 'MXPK11' }, { body: 'sedan' }, { modelKeys: ['toyota|prius'] }]) {
    assert.notEqual(matchOgFrontConnector(app, [row(change)]).status, 'matched');
  }
});
test('model with multiple connector periods needs a year split', () => {
  assert.equal(matchOgFrontConnector(app, [row({ to: 2013 }), row({ row: 3, from: 2014, connector: '1' })]).reason, 'multiple_og_connector_types');
});
test('an unqualified model source cannot override a simultaneous chassis-specific branch', () => {
  const other = row({ row: 3, chassis: 'MXPK11', connector: '1' });
  assert.equal(matchOgFrontConnector(app, [row(), other]).reason, 'multiple_og_connector_types');
});
