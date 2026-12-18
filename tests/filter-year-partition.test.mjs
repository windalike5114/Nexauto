import test from 'node:test';
import assert from 'node:assert/strict';
import { partitionFilterApplicationYears } from '../scripts/catalog/filter-application-year-partition.mjs';

test('year partitions preserve every catalog year once and retain unsupported segments', () => {
  const app = { application_id: 'old', model_id: 'm', series_id: 's', variant_id: 'v', powertrain_id: 'p', status: 'active' };
  const years = [2008, 2009, 2010, 2011, 2012];
  const parts = partitionFilterApplicationYears(app, years, [{ years: [2008, 2009] }, { years: [2011, 2012] }]);
  assert.deepEqual(parts.map(row => row.years), [[2008, 2009], [2010], [2011, 2012]]);
  assert.deepEqual(parts.flatMap(row => row.years), years);
  assert.equal(parts[0].application.application_id, 'old');
  assert.equal(new Set(parts.map(row => row.application.application_id)).size, 3);
  assert(parts.every(row => row.application.powertrain_id === 'p' && row.application.variant_id === 'v'));
  assert.deepEqual(partitionFilterApplicationYears(app, years, [{ years: [2008, 2009] }, { years: [2011, 2012] }]), parts);
});

test('partitions keep gaps in catalog years instead of inventing absent years', () => {
  const app = { application_id: 'old', model_id: 'm', series_id: 's', variant_id: 'v', powertrain_id: 'p' };
  assert.deepEqual(partitionFilterApplicationYears(app, [2008, 2010], [{ years: [2008, 2010] }]).map(row => row.years), [[2008], [2010]]);
});
