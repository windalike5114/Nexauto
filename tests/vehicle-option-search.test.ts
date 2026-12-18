import test from 'node:test';
import assert from 'node:assert/strict';
import { searchFinderOptions } from '../src/domain/vehicle-finder';

const options = [{id:'a',name:'TOYOTA'},{id:'b',name:'Mercedes-Benz'},{id:'c',name:'CR-V / CRV'},
  {id:'d',name:'Škoda'},{id:'e',name:'1NZ-FE 1.5L Petrol'},{id:'f',name:'2015'}];

test('vehicle option lookup accepts partial names, aliases, punctuation, codes and year input',()=>{
  for(const [query,id] of [['toy','a'],['mercedes benz','b'],['crv','c'],['SKODA','d'],['1nzfe petrol','e'],['2015','f']]) {
    assert.deepEqual(searchFinderOptions(options,query).map(option=>option.id),[id],query);
  }
  assert.deepEqual(searchFinderOptions(options,'petrol toy'),[]);
  assert.deepEqual(searchFinderOptions(options,'unknown'),[]);
  assert.deepEqual(searchFinderOptions(options,'a'),options.filter(option=>['a','d'].includes(option.id)));
});

test('search keeps catalogue option identities and existing order without accepting free text as a selection',()=>{
  const before=structuredClone(options);
  for(const query of ['','  ',' - ']) assert.deepEqual(searchFinderOptions(options,query),options);
  assert.equal(searchFinderOptions(options,'benz')[0],options[1]);
  assert.deepEqual(searchFinderOptions([],''),[]);
  assert.deepEqual(options,before);
});
