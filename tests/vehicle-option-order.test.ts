import test from 'node:test';
import assert from 'node:assert/strict';
import {POPULAR_FINDER_MAKES,popularFinderModels,groupFinderOptions} from '../src/domain/vehicle-finder';

test('popular makes and other makes are each alphabetical without mutating catalogue identities',()=>{
  const options=[{id:'vw',name:'Volkswagen'},{id:'toyota',name:'TOYOTA'},{id:'audi',name:'Audi'},{id:'ford',name:'ford'}];
  const before=structuredClone(options);
  const groups=groupFinderOptions(options,POPULAR_FINDER_MAKES);
  assert.deepEqual(groups.popular.map(row=>row.id),['ford','toyota']);
  assert.deepEqual(groups.other.map(row=>row.id),['audi','vw']);
  assert.deepEqual(options,before);
  assert.equal(groups.popular[0],options[3]);
});

test('model priorities are make-specific and recognise display family aliases and punctuation',()=>{
  const options=[{id:'vitz',name:'Vitz'},{id:'rav4',name:'RAV 4'},{id:'corolla',name:'COROLLA / AURIS'},
    {id:'alphard',name:'Alphard'},{id:'aqua',name:'Aqua'}];
  const groups=groupFinderOptions(options,popularFinderModels('toyota'));
  assert.deepEqual(groups.popular.map(row=>row.id),['aqua','corolla','rav4']);
  assert.deepEqual(groups.other.map(row=>row.id),['alphard','vitz']);
  assert.equal(groupFinderOptions([{id:'jazz',name:'JAZZ'}],popularFinderModels('Honda')).popular.length,1);
  assert.equal(groupFinderOptions([{id:'crv',name:'CR V'}],popularFinderModels('Honda')).popular.length,1);
  assert.deepEqual(popularFinderModels('Unknown make'),[]);
  assert.equal(groupFinderOptions(options,popularFinderModels('Honda')).popular.length,0);
});

test('natural alphabetical details preserve duplicate names, empty lists and descending years',()=>{
  const options=[{id:'b',name:'Series 10'},{id:'c',name:'Series 2'},{id:'a',name:'Series 2'}];
  assert.deepEqual(groupFinderOptions(options).other.map(row=>row.id),['a','c','b']);
  assert.deepEqual(groupFinderOptions([]),{popular:[],other:[]});
  const years=[{id:'2026',name:'2026'},{id:'2025',name:'2025'},{id:'2024',name:'2024'}];
  assert.deepEqual(groupFinderOptions(years,[],false).other,years);
});

test('a make outside the popular make group can have its own popular models without changing catalogue identities',()=>{
  for(const make of ['Audi','BMW','Hyundai','Kia','Land Rover','Lexus','Mercedes-Benz',
    'MG','Mini','Peugeot','Renault','Skoda','SsangYong','Tesla','Volvo','Isuzu','Volkswagen']){
    assert.equal(POPULAR_FINDER_MAKES.some(name=>name.toUpperCase()===make.toUpperCase()),false);
    assert(popularFinderModels(make).length>=2,make);
  }
  const options=[{id:'bmw8',name:'8'},{id:'bmw3',name:'3'},{id:'bmwx5',name:'X5'},{id:'bmw2',name:'2'}];
  const groups=groupFinderOptions(options,popularFinderModels('BMW'));
  assert.deepEqual(groups.popular.map(row=>row.id),['bmw3','bmwx5']);
  assert.deepEqual(groups.other.map(row=>row.id),['bmw2','bmw8']);
  assert.equal(groups.popular[0],options[1]);
});

test('curated make priority puts Toyota first, adds Holden and leaves other makes alphabetical',()=>{
  assert.deepEqual(POPULAR_FINDER_MAKES,['Toyota','Mazda','Ford','Mitsubishi','Honda','Suzuki','Holden','Nissan','Subaru']);
  const names=['Audi','Holden','Subaru','Ford','Toyota','Mazda','Suzuki','Mitsubishi','Nissan','Honda','BMW'];
  const options=names.map(name=>({id:name.toLowerCase(),name}));
  const groups=groupFinderOptions(options,POPULAR_FINDER_MAKES,true,'listed');
  assert.deepEqual(groups.popular.map(row=>row.name),POPULAR_FINDER_MAKES);
  assert.deepEqual(groups.other.map(row=>row.name),['Audi','BMW']);
  assert.deepEqual(options.map(row=>row.name),names);
  const subset=groupFinderOptions([{id:'ford',name:'FORD'},{id:'toyota',name:'Toyota'}],POPULAR_FINDER_MAKES,true,'listed');
  assert.deepEqual(subset.popular.map(row=>row.id),['toyota','ford']);
  assert.deepEqual(groupFinderOptions([{id:'cruze',name:'Cruze'},{id:'barina',name:'Barina'}],popularFinderModels('Holden')).popular.map(row=>row.name),['Barina','Cruze']);
});

test('make labels with spaces or hyphens match curated models without broad prefix matches or synthetic options',()=>{
  assert.deepEqual(groupFinderOptions([{id:'c',name:'C-CLASS'},{id:'clc',name:'CLC-CLASS'}],
    popularFinderModels('MERCEDES-BENZ')).popular.map(row=>row.id),['c']);
  assert.deepEqual(groupFinderOptions([{id:'discovery',name:'DISCOVERY'},{id:'defender',name:'DEFENDER'}],
    popularFinderModels('LAND ROVER')).popular.map(row=>row.id),['discovery']);
  assert.deepEqual(groupFinderOptions([],popularFinderModels('Audi')),{popular:[],other:[]});
  assert.equal(groupFinderOptions([{id:'truck',name:'ELF'}],popularFinderModels('Isuzu')).popular.length,0);
});
