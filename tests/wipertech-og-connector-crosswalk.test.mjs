import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveConnectorCrosswalk, mappedVehicleConnector } from '../scripts/catalog/wipertech-og-connector-crosswalk.mjs';
test('user-confirmed mappings override conflicting source votes', () => {
  const rows = deriveConnectorCrosswalk(['WUA','WTAWPB','WTASP'], [{ id:'1', codes:['WUA'], ogCode:'7', family:'a' }]);
  assert.deepEqual(rows.map(row=>row.og_code), ['2','1','3']);
});
test('a fixed inferred mapping needs agreement across independent model families', () => {
  const evidence=[{id:'1',codes:['X'],ogCode:'10',family:'a'},{id:'2',codes:['X'],ogCode:'10',family:'a'}];
  assert.equal(deriveConnectorCrosswalk(['X'],evidence)[0].og_code,null);
  evidence.push({id:'3',codes:['X'],ogCode:'10',family:'b'});
  assert.equal(deriveConnectorCrosswalk(['X'],evidence)[0].og_code,'10');
  evidence.push({id:'4',codes:['X'],ogCode:'4',family:'c'});
  assert.equal(deriveConnectorCrosswalk(['X'],evidence)[0].og_code,null);
});
test('conflicting codes can be mapped only within their confirmed vehicle scope', () => {
  const map=new Map([['X',{og_code:null}]]);
  assert.deepEqual(mappedVehicleConnector({connectorCodes:['X'],scopedOgCode:'6'},map),{code:'6',basis:'same_vehicle_scoped_crosswalk'});
  assert.equal(mappedVehicleConnector({connectorCodes:['X'],scopedOgCode:'18'},map).code,null);
});
test('different codes on two front arms must resolve to the same numeric connector', () => {
  const map=new Map([['WUA',{og_code:'2'}],['Y',{og_code:'2'}],['Z',{og_code:'1'}]]);
  assert.equal(mappedVehicleConnector({connectorCodes:['WUA','Y']},map).code,'2');
  assert.equal(mappedVehicleConnector({connectorCodes:['WUA','Z'],scopedOgCode:'4'},map).code,null);
  assert.equal(mappedVehicleConnector({connectorCodes:['WUA','UNKNOWN'],scopedOgCode:'2'},map).code,'2');
  assert.equal(mappedVehicleConnector({connectorCodes:['Y','UNKNOWN'],scopedOgCode:'4'},map).code,null);
});
