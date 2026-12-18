import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { normalizePartNumber,prepareCatalogueEntry,searchCatalogue,filterCatalogue,sortCatalogue,catalogueFacets,categoryFromDatabase,readCategory,
  type CatalogueEntry } from '../src/domain/catalogue';
import { buildCataloguePage } from '../src/interface/catalogue';
import { parseCatalogueRequest,catalogueRequestFromLocation,createCataloguePageHandler,cataloguePageResponse,catalogueMatchLabel } from '../src/interface/catalogue';
import { catalogueSearchReferences,makeCatalogueReferenceReader } from '../src/infrastructure/catalogue';
import { fixtureGuard } from './helpers/quota-fixture';
const entry=(sku:string,change:Partial<CatalogueEntry>={}):CatalogueEntry=>({id:sku,sku,name:'Front pad Toyota',category:'brakes',price:50,image:'/item.png',href:'/brake-pads/'+sku,purchasable:true,attributes:{position:['Front']},...change});
const products=[prepareCatalogueEntry(entry('NBP1200',{status:'not-listed',searchReferences:[{value:'DB1802',kind:'cross-reference',source:'Bendix DB'},{value:'04465-42180',kind:'oe',source:'Toyota OE'}]})),
  prepareCatalogueEntry(entry('NBP1201',{name:'Use with NBP1200',status:'fits',price:10})),
  prepareCatalogueEntry(entry('NOF1700',{category:'filters',name:'Oil filter cartridge',attributes:{filter_type:['Cartridge'],height_mm:['79'],thread_size:['M20']},searchReferences:[{value:'J-679',kind:'supplier',source:'Topstar'}]}))];
const vehicle={makeId:'make',modelId:'model',year:'2017',make:'Toyota',model:'Corolla',applicationId:'exact'};
test('B8 A50: canonical part numbers accept case, spacing, separators and NFKC without changing SKU identity',()=>{
  for(const query of ['NBP1200','nbp-1200','N B P 1200','ＮＢＰ－１２００','nbp–1200']){
    const page=buildCataloguePage(products,parseCatalogueRequest({query}),null);assert.equal(page.items[0]?.sku,'NBP1200');assert.equal(page.items[0]?.searchMatch?.kind,'sku');
  }
  assert.equal(normalizePartNumber(' 04465-42180 '),'0446542180');
  assert.equal(buildCataloguePage(products,parseCatalogueRequest({query:'04465 42180'}),null).items[0]?.searchMatch?.source,'Toyota OE');
  assert.equal(buildCataloguePage(products,parseCatalogueRequest({query:'j 679'}),null).items[0]?.sku,'NOF1700');
});
test('B8 selected vehicle matches lead unconfirmed identifiers while compatible-only filtering controls eligibility',()=>{
  const page=buildCataloguePage(products,parseCatalogueRequest({query:'NBP1200',sort:'price-asc'}),vehicle);
  assert.equal(page.items[0]?.sku,'NBP1201');assert.equal(page.items[0]?.status,'fits');
  assert.equal(page.items[1]?.sku,'NBP1200');assert.equal(page.items[1]?.status,'not-listed');
  const fitted=buildCataloguePage(products,parseCatalogueRequest({query:'NBP1200',fit:true}),vehicle);
  assert.deepEqual(fitted.items.map(item=>item.sku),['NBP1201']);
  const reference=buildCataloguePage(products,parseCatalogueRequest({query:'DB-1802',fit:true}),vehicle);assert.equal(reference.total,0);
});
test('B8 only registered previous aliases resolve; arbitrary W suffixes do not become equivalent references',()=>{
  const rows=[prepareCatalogueEntry(entry('NBP1212',{searchReferences:[{value:'DB1849',kind:'cross-reference',source:'Bendix DB'}]})),prepareCatalogueEntry(entry('NBP2000',{searchReferences:[{value:'DB1848',kind:'cross-reference',source:'Bendix DB'}]}))];
  for(const query of ['DB1849W','db-1849w','brake-pad-NBP1212'])assert.equal(filterCatalogue(rows,'all',query,{})[0]?.sku,'NBP1212');
  assert.equal(filterCatalogue(rows,'all','DB1848W',{}).length,0);
  const ambiguous=[...rows,prepareCatalogueEntry(entry('NBP1213',{searchReferences:[{value:'DB1849',kind:'cross-reference',source:'Bendix DB'}]}))];
  assert.equal(filterCatalogue(ambiguous,'all','DB1849',{}).length,2);
});
test('B8 reference prefix and natural-language matches are explicit and cannot fabricate fitment',()=>{
  const prefix=buildCataloguePage(products,parseCatalogueRequest({query:'NBP12'}),vehicle);assert.equal(prefix.items[0]?.searchMatch?.kind,'prefix');
  assert.equal(buildCataloguePage(products,parseCatalogueRequest({query:'front TOYOTA'}),null).total,1);
  assert.equal(buildCataloguePage(products,parseCatalogueRequest({query:'no-such-part'}),null).total,0);
  const raw=entry('A1',{attributes:{'Cross references':['R2591P'],'Part references':['123456']}});
  assert.equal(filterCatalogue([raw],'all','r-2591p',{}).length,1);assert.equal(filterCatalogue([raw],'all','123456',{}).length,1);
  assert.equal(buildCataloguePage([raw],parseCatalogueRequest({query:'123'}),null).items[0]?.searchMatch,undefined);
});
test('B8 A48: deterministic whole-result sorting precedes 24-item pagination regardless of input order',()=>{
  const rows=Array.from({length:73},(_,i)=>entry('NBP'+String(1200+i),{status:i===72?'fits':'not-listed',price:10}));
  const pages=[1,2,3,4].map(page=>buildCataloguePage([...rows].reverse(),parseCatalogueRequest({page}),vehicle));
  assert.deepEqual(pages.map(page=>page.items.length),[24,24,24,1]);assert.equal(pages[0]?.items[0]?.sku,'NBP1272');
  assert.equal(new Set(pages.flatMap(page=>page.items.map(item=>item.sku))).size,73);
  const sorted=buildCataloguePage(rows,parseCatalogueRequest({}),null),shuffled=buildCataloguePage([...rows].reverse(),parseCatalogueRequest({}),null);
  assert.deepEqual(sorted.items.map(item=>item.sku),shuffled.items.map(item=>item.sku));
  assert.equal(buildCataloguePage(rows,parseCatalogueRequest({query:'NBP1272',page:99}),null).page,1);
  assert.equal(sortCatalogue([entry('A2'),entry('A1')],'name-asc',false)[0]?.sku,'A1');
  assert.equal(sortCatalogue([entry('A1',{purchasable:false}),entry('A2')],'featured',false)[0]?.sku,'A2');
  assert.equal(sortCatalogue([entry('A1',{price:1}),entry('A2',{price:2})],'price-desc',false)[0]?.sku,'A2');
});
test('B8 A49: search-scoped category counts, disjunctive facets and clear behavior share the same eligible result set',()=>{
  const rows=[entry('A1',{category:'filters',name:'Target oil filter',attributes:{filter_type:['Spin-On'],height_mm:['90'],thread_size:['M20']}}),
    entry('A2',{category:'filters',name:'Target oil filter',attributes:{filter_type:['Spin-On'],height_mm:['100'],thread_size:['M22']}}),
    entry('A3',{category:'filters',name:'Other oil filter',attributes:{filter_type:['Cartridge'],height_mm:['90'],thread_size:['M20']}}),entry('A4',{name:'Target brake'})];
  const page=buildCataloguePage(rows,parseCatalogueRequest({category:'filters',query:'Target',facets:{thread_size:'M20',height_mm:'90'}}),null);
  assert.equal(page.total,1);assert.equal(page.counts.filters,2);assert.equal(page.counts.brakes,1);assert.equal(page.counts.all,3);
  assert.deepEqual(page.facets.find(facet=>facet.key==='thread_size')?.values,['M20']);
  const zero=buildCataloguePage(rows,parseCatalogueRequest({category:'filters',query:'Target',facets:{thread_size:'absent'}}),null);
  assert.equal(zero.total,0);assert.ok(zero.facets.find(facet=>facet.key==='thread_size')?.values.includes('absent'));
  assert.equal(buildCataloguePage(rows,parseCatalogueRequest({category:'filters',query:'Target'}),null).total,2);
  assert.deepEqual(catalogueFacets([], 'all',{}),[]);
});
test('B8 internal search documents, source lists and private identities never enter the client page',()=>{
  const page=buildCataloguePage(products,parseCatalogueRequest({query:'0446542180'}),vehicle),raw=JSON.stringify(page);
  assert.ok(page.items[0]?.searchMatch);assert.doesNotMatch(raw,/"(?:searchIndex|searchReferences|searchRank|productId|variantId|matchedApplicationIds)"/);
  assert.equal(cataloguePageResponse.safeParse(page).success,true);
  const rawEntry={...page.items[0],productId:'private',searchIndex:{private:'data'},attributes:{position:['Front'],private_ids:['secret']}};
  const sanitized=cataloguePageResponse.parse({...page,items:[rawEntry]});assert.equal('productId' in sanitized.items[0]!,false);assert.equal('private_ids' in sanitized.items[0]!.attributes,false);
});
test('B8 query/location validation cannot request a hidden category, export, arbitrary facet or oversized page',()=>{
  for(const input of [{category:'batteries'},{all:true},{pageSize:1000},{page:0},{page:10001},{facets:{position:'Front'}},{category:'filters',facets:{stock:'999'}},{query:'x'.repeat(121)}])assert.throws(()=>parseCatalogueRequest(input));
  const location=catalogueRequestFromLocation({q:'  DB-1802 ',category:'brakes',sort:'unknown','f.position':'Rear',fit:'vehicle'});
  assert.equal(location.query,'DB-1802');assert.equal(location.sort,'featured');assert.equal(location.fit,true);
  assert.equal(catalogueRequestFromLocation({fit:'vehicle'},1,false).fit,false);assert.equal(readCategory('hidden'),'all');assert.equal(categoryFromDatabase('filter'),'filters');assert.equal(categoryFromDatabase('other'),'all');
});
test('B8 metadata references keep explicit source and type without publishing supplier strategy',()=>{
  const refs=catalogueSearchReferences({brake:{supplierRef:'DB1802'},filter:{supplierRef:'R2591P',topstarRef:'J-679'},attributes:{cross_references:['DB1; DB2'],oe_numbers:['04465-42180'],supplier_ref:'CDB1802',inventory_mode:'supplier_dispatch'}});
  assert.ok(refs.some(ref=>ref.kind==='oe'&&ref.value==='04465-42180'));assert.ok(refs.some(ref=>ref.kind==='supplier'&&ref.source==='Topstar'));
  assert.equal(refs.some(ref=>ref.value==='supplier_dispatch'),false);
  for(const kind of ['sku','alias','oe','supplier','cross-reference','prefix'] as const)assert.ok(catalogueMatchLabel({sku:'DIFFERENT',crossReferences:[],searchMatch:{kind,value:'ID1',source:'Source'}}).includes('ID1'));
});
test('B8 actual SDK reference reads are scoped, verified and active; review links fail validation',async()=>{
  const urls:string[]=[];
  const row={verification_status:'verified',relation_type:'exact_cross_reference',product_variant:{sku:'NBP1200',active:true,product:{active:true,visibility_status:'public'}},reference:{reference_scheme:'toyota_oe',reference_value:'04465-42180',lifecycle_status:'active'}};
  const client=createClient('http://127.0.0.1:54321','synthetic',{global:{fetch:async input=>{urls.push(String(input));return new Response(JSON.stringify([row]),{headers:{'Content-Type':'application/json'}});}}});
  const read=makeCatalogueReferenceReader(()=>client),result=await read(['NBP1200']);assert.equal(result.get('NBP1200')?.[0]?.kind,'oe');
  assert.match(urls[0]??'',/verification_status=eq.verified/);assert.match(urls[0]??'',/reference.lifecycle_status=eq.active/);assert.match(urls[0]??'',/product_variant.sku=in/);
  assert.equal((await read([])).size,0);await assert.rejects(read(Array(501).fill(0).map((_,i)=>String(i))));
  const bad=makeCatalogueReferenceReader(()=>createClient('http://127.0.0.1:54321','synthetic',{global:{fetch:async()=>new Response(JSON.stringify([{...row,verification_status:'review'}]),{headers:{'Content-Type':'application/json'}})}}));
  await assert.rejects(bad(['NBP1200']));
});
test('B8 HTTP rejects filter and selection mismatches and strips unapproved output after quota checks',async()=>{
  const input=parseCatalogueRequest({query:'NBP1200'}),page=buildCataloguePage(products,input,null),send=(query:unknown)=>new Request('https://shop.test/api/catalogue/page',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(query)});
  const mismatch=createCataloguePageHandler({guard:fixtureGuard(),vehicle:async()=>null,read:async()=>({ok:true,value:{...page,filterKey:'stale'}})});
  assert.equal((await mismatch(send(input))).status,409);
  const good=createCataloguePageHandler({guard:fixtureGuard(),vehicle:async()=>null,read:async()=>({ok:true,value:page})});assert.equal((await good(send(input))).status,200);
  const malformed=createCataloguePageHandler({guard:fixtureGuard(),vehicle:async()=>null,read:async()=>({ok:true,value:{...page,items:Array(25).fill(page.items[0])}})});assert.equal((await malformed(send(input))).status,500);
  const denial=createCataloguePageHandler({guard:async()=>({headers:new Headers(),response:Response.json({}, {status:429})}),vehicle:async()=>{throw Error('must not read');},read:async()=>({ok:true,value:page})});assert.equal((await denial(send(input))).status,429);
});
test('B8 repeated search cannot leave relevance attached to a later blank search',()=>{
  const matched=searchCatalogue(products,'NBP1200');assert.equal(matched[0]?.searchRank,0);
  const reset=searchCatalogue(matched,'');assert.ok(reset.every(entry=>entry.searchRank===0&&entry.searchMatch===undefined));
  assert.equal(filterCatalogue([entry('B1',{category:'batteries'})],'all','',{}).length,0);
});
