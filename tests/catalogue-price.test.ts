import test from 'node:test';
import { mockRegularTradingDate } from './helpers/regular-trading-date';

import assert from 'node:assert/strict';
import {cataloguePriceLabel,catalogueComparePriceLabel,buildCataloguePage,cataloguePageResponse,parseCatalogueRequest} from '../src/interface/catalogue';
import {wiperPairPricing} from '../lib/domain/pricing';
mockRegularTradingDate();

test('preview catalogue entries never display a sale price',()=>{
  assert.equal(cataloguePriceLabel({purchasable:false,price:59.99,outOfStock:false}),'Preview');
  assert.equal(cataloguePriceLabel({purchasable:false,price:0,outOfStock:false}),'Preview');
  assert.equal(cataloguePriceLabel({purchasable:true,price:59.99,outOfStock:false}),'$59.99');
  assert.equal(cataloguePriceLabel({purchasable:true,price:0,outOfStock:false}),'Enquire');
  assert.equal(cataloguePriceLabel({purchasable:false,price:59.99,outOfStock:true}),'$59.99');
});

test('reference prices accompany known sale prices, including out of stock, but never preview or enquiry prices',()=>{
  const item={purchasable:true,outOfStock:false,price:59.99,compareAtPrice:89};
  assert.equal(catalogueComparePriceLabel(item),'$89.00');
  assert.equal(catalogueComparePriceLabel({...item,purchasable:false,outOfStock:true}),'$89.00');
  assert.equal(catalogueComparePriceLabel({...item,purchasable:false}),null);
  assert.equal(catalogueComparePriceLabel({...item,price:0}),null);
  for(const compareAtPrice of [null,undefined,0,-1,59.99,40,Infinity,NaN])assert.equal(catalogueComparePriceLabel({...item,compareAtPrice}),null);
  assert.equal(wiperPairPricing.compareAtPrice,89);
  assert.equal(wiperPairPricing.salePrice,59.99);
  assert.equal(wiperPairPricing.bundleTotals[2],109.99);
});

test('catalogue serialization carries validated reference prices without altering purchase eligibility',()=>{
  const entry={id:'pair',sku:'WPFP1826',name:'Front pair',category:'wipers',price:59.99,compareAtPrice:89,image:'/pair.png',href:'/wipers/WPFP1826',purchasable:true,attributes:{}} satisfies Parameters<typeof buildCataloguePage>[0][number];
  const request=parseCatalogueRequest({category:'wipers'}),page=buildCataloguePage([entry],request,null);
  assert.equal(page.items[0]?.compareAtPrice,89);
  assert.equal(page.items[0]?.price,59.99);
  assert.equal(cataloguePageResponse.safeParse(page).success,true);
  for(const compareAtPrice of [-1,Infinity,NaN,'89']){
    assert.equal(cataloguePageResponse.safeParse({...page,items:page.items.map(item=>({...item,compareAtPrice}))}).success,false);
  }
  assert.equal(cataloguePageResponse.safeParse({...page,items:page.items.map(item=>({...item,compareAtPrice:null}))}).success,true);
});
