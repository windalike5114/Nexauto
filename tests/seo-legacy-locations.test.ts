import test from 'node:test';
import assert from 'node:assert/strict';
import {legacyProductSku,isPublicCommercialOffer,commercialOffer,type CommercialProduct} from '../src/domain/commerce';
import {makeReadLegacyProductSku} from '../src/application/commerce';
import {makeLegacyProductReferences} from '../src/infrastructure/commerce';
import {legacyCatalogueLocation,obsoleteCatalogueLocation,alternateProductLocation} from '../src/interface/seo';
import LegacyPartsPage from '../app/parts/page';
import nextConfig from '../next.config.mjs';

const references=[{sku:'NOF1735',slug:'topstar-oil-filter-j-785b'}];
const product:CommercialProduct={productId:'fixture-product',variantId:'fixture-variant',sku:'NOF1735',category:'filter',name:'Fixture',price:20,stock:0,productActive:true,variantActive:true,visibilityStatus:'public',contentStatus:'approved',commerceStatus:'active',checkoutEnabled:true,attributes:{}};

test('legacy oil-filter references map only exact, unique catalogue identities',()=>{
  assert.equal(legacyProductSku('topstar-oil-filter-j-785b',references),'NOF1735');
  assert.equal(legacyProductSku('TOPSTAR-OIL-FILTER-J-785B',references),'NOF1735');
  assert.equal(legacyProductSku('vehicle-battery-din65lh-agm',references),null);
  assert.equal(legacyProductSku('topstar-oil-filter-j-785b',[...references,...references]),null);
  const actual=makeLegacyProductReferences();
  for(const [slug,sku] of [['j-785b','NOF1735'],['j-598','NOF1755'],['j-516','NOF1768']])assert.equal(actual.findSku(`topstar-oil-filter-${slug}`),sku);
  assert.equal(actual.findSku('topstar-oil-filter-uj-2273'),null);
});

test('legacy destinations and sitemap eligibility exclude missing, inactive and private products but retain public out-of-stock pages',async()=>{
  const references={findSku:(slug:string)=>slug==='known'?'NOF1735':null};
  const offer=commercialOffer(product);
  let calls=0;
  const read=makeReadLegacyProductSku(references,async()=>{calls++;return {ok:true,value:[offer]};});
  assert.deepEqual(await read('missing'),{ok:true,value:null});assert.equal(calls,0);
  assert.deepEqual(await read('known'),{ok:true,value:'NOF1735'});assert.equal(offer.purchasable,false);
  const variants:Partial<CommercialProduct>[]=[{productActive:false},{visibilityStatus:'internal'},{visibilityStatus:'archived'}];
  for(const changes of variants){
    const hidden={...offer,...changes};
    assert.equal(isPublicCommercialOffer(hidden),false);
    assert.deepEqual(await makeReadLegacyProductSku(references,async()=>({ok:true,value:[hidden]}))('known'),{ok:true,value:null});
  }
  assert.deepEqual(await makeReadLegacyProductSku(references,async()=>({ok:true,value:[]}))('known'),{ok:true,value:null});
  assert.deepEqual(await makeReadLegacyProductSku(references,async()=>({ok:false,error:'CATALOGUE_UNAVAILABLE'}))('known'),{ok:false,error:'CATALOGUE_UNAVAILABLE'});
  assert.deepEqual(await makeReadLegacyProductSku(references,async()=>{throw Error('fixture outage');})('known'),{ok:false,error:'CATALOGUE_UNAVAILABLE'});
});

test('legacy catalogue URLs drop only the unused show parameter, preserving shopping and campaign state without redirect loops',async()=>{
  const params={category:'bulbs',page:'2',q:'H1 & H11',show:'36',utm_source:'newsletter','f.Voltage':'12V',tag:['one','two']};
  const location=legacyCatalogueLocation(params),query=new URL(location,'https://example.invalid').searchParams;
  assert.equal(query.has('show'),false);assert.equal(query.get('category'),'bulbs');assert.equal(query.get('q'),'H1 & H11');
  assert.equal(query.get('page'),'2');assert.equal(query.get('utm_source'),'newsletter');assert.deepEqual(query.getAll('tag'),['one','two']);
  assert.equal(obsoleteCatalogueLocation({}),null);assert.equal(obsoleteCatalogueLocation({show:'24'}),'/shop');
  assert.equal(legacyCatalogueLocation({show:['24','36'],q:undefined}),'/shop');
  await assert.rejects(LegacyPartsPage({searchParams:Promise.resolve({category:'bulbs'})}),{digest:'NEXT_REDIRECT;replace;/shop?category=bulbs;308;'});
});

test('reversed wiper SKUs permanently share the real product identity while retaining fitment and rear-add-on selections',()=>{
  for(const [requested,canonical] of [['WPFP2219','WPFP1922'],['WPFP1917','WPFP1719'],['WPFP2616','WPFP1626']]){
    assert.equal(alternateProductLocation(requested,canonical,{rearAddonId:'fixture-addon',applicationId:'fixture-vehicle'}),`/wipers/${canonical}?rearAddonId=fixture-addon&applicationId=fixture-vehicle`);
    assert.equal(alternateProductLocation(canonical,canonical,{}),null);
  }
  assert.equal(nextConfig.htmlLimitedBots.test('Googlebot'),true);
  assert.equal(nextConfig.htmlLimitedBots.test('ordinary-browser'),true);
});
