import test from 'node:test';
import assert from 'node:assert/strict';
import {productCrossReferences,catalogueCrossReferences,type CatalogueEntry} from '../src/domain/catalogue';
import {buildCataloguePage,parseCatalogueRequest,cataloguePageResponse,catalogueMatchLabel} from '../src/interface/catalogue';

test('cross references preserve source codes and remove blank, duplicate and self references within public limits',()=>{
  const values=[' Z411 / Z547 ','Z411 / Z547','NOF1700','no-f1700','', 'DB-1481','db1481','x'.repeat(161)];
  const before=[...values];
  assert.deepEqual(productCrossReferences('NOF1700',values),['Z411 / Z547','DB-1481']);
  assert.deepEqual(values,before);
  assert.deepEqual(productCrossReferences('NOF1700',[]),[]);
  assert.equal(productCrossReferences('NOF1700',Array.from({length:30},(_,index)=>'Z'+index)).length,20);
});

test('search labels do not repeat visible SKU or cross references while keeping distinct OE and previous-code matches',()=>{
  const entry={sku:'NBP1537',crossReferences:['DB1481']};
  assert.equal(catalogueMatchLabel(entry),'');
  assert.equal(catalogueMatchLabel({...entry,searchMatch:{kind:'sku',value:'NBP1537',source:'NexAuto'}}),'');
  assert.equal(catalogueMatchLabel({...entry,searchMatch:{kind:'cross-reference',value:'DB-1481',source:'Bendix DB'}}),'');
  assert.match(catalogueMatchLabel({...entry,searchMatch:{kind:'oe',value:'04465-42180',source:'Toyota'}}),/OE number: 04465-42180/);
  assert.match(catalogueMatchLabel({...entry,searchMatch:{kind:'alias',value:'OLD-CODE',source:'NexAuto'}}),/Previous code: OLD-CODE/);
});

test('only filter and brake catalogue entries publish curated cross references, without expanding search-only metadata',()=>{
  const entry:CatalogueEntry={id:'private',sku:'NOF1700',name:'Filter',category:'filters',price:18,image:'/filter.png',href:'/oil-filters/NOF1700',purchasable:true,attributes:{},
    crossReferences:['Z411'],searchReferences:[{value:'private-supplier-code',kind:'supplier',source:'internal'},{value:'old-alias',kind:'alias',source:'internal'}]};
  assert.deepEqual(catalogueCrossReferences(entry),['Z411']);
  assert.deepEqual(catalogueCrossReferences({...entry,category:'brakes',sku:'NBP1537',crossReferences:['DB1481']}),['DB1481']);
  assert.deepEqual(catalogueCrossReferences({...entry,crossReferences:undefined}),[]);
  assert.deepEqual(catalogueCrossReferences({...entry,category:'bulbs'}),[]);
  const page=buildCataloguePage([entry],parseCatalogueRequest({category:'filters'}),null);
  assert.deepEqual(page.items[0]?.crossReferences,['Z411']);
  assert.equal('searchReferences' in (page.items[0]??{}),false);
  assert.equal(cataloguePageResponse.safeParse(page).success,true);
  for(const crossReferences of [[''],['x'.repeat(161)],Array.from({length:21},()=> 'Z411')]){
    assert.equal(cataloguePageResponse.safeParse({...page,items:page.items.map(item=>({...item,crossReferences}))}).success,false);
  }
  assert.equal(cataloguePageResponse.safeParse({...page,items:page.items.map(item=>({...item,category:'bulbs'}))}).success,false);
});
