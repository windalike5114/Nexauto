import test from 'node:test';
import assert from 'node:assert/strict';
import {correctedPairedFamily,planPairedOwnership} from '../scripts/catalog/paired-vehicle-ownership-policy.mjs';

const source={id:'source',make:'CITROEN',model:'C4',series:'UA_',body:'MPV',engine:'RFJ',variantId:'mpv',powertrainId:'rfj',years:[2006,2007],status:'active'};
const target={...source,id:'canonical',model:'C4 GRAND PICASSO'};
test('ownership correction uses platform and compatible body, not model text alone',()=>{
  assert.equal(correctedPairedFamily(source),'C4 GRAND PICASSO');
  assert.equal(correctedPairedFamily({...source,series:'UD_'}),'C4 PICASSO');
  assert.equal(correctedPairedFamily({...source,series:'DA_'}),'C4 GRAND PICASSO');
  assert.equal(correctedPairedFamily({...source,series:'UA_',body:'Hatchback'}),null);
  assert.equal(correctedPairedFamily({...source,series:null,body:'SUV',engine:'2L 4B11'}),'C4 AIRCROSS');
  assert.equal(correctedPairedFamily({...source,series:null,body:'SUV',engine:'1.6L EP6'}),null);
  assert.equal(correctedPairedFamily({...source,make:'MERCEDES-BENZ',model:'SL',series:'170.435',body:'Convertible'}),'SLK');
});
test('exact canonical duplicates merge while engine or variant mismatches fail',()=>{
  assert.equal(planPairedOwnership([source],[target])[0].mode,'merge');
  for(const change of [{powertrainId:'other'},{variantId:'suv'},{status:'inactive'}])assert.throws(()=>planPairedOwnership([source],[{...target,...change}]));
  assert.throws(()=>planPairedOwnership([source],[target,{...target,id:'duplicate'}]));
});
test('year partitions retain connector boundaries and require complete non-overlapping coverage',()=>{
  const later={...source,id:'later',years:[2008,2009]};
  const broad={...target,years:[2006,2007,2008,2009]};
  const plan=planPairedOwnership([source,later],[broad]);
  assert(plan.every(row=>row.mode==='partition'));
  assert.deepEqual(plan.map(row=>row.years),[[2006,2007],[2008,2009]]);
  assert.throws(()=>planPairedOwnership([source],[broad]));
  assert.throws(()=>planPairedOwnership([source,{...later,years:[2007,2008,2009]}],[broad]));
});
