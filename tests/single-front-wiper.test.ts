import test from 'node:test';
import assert from 'node:assert/strict';
import {buildWiperFrontSingleSku,parseWiperFrontSingleSku,parseWiperFrontPairSku,isApprovedWiperSet} from '../src/domain/storefront-read';
import {wiperDecision,frontWiperFitmentProduct,compatibleRearLength,type WiperEvidence} from '../src/domain/fitment';
import {frontWiperAttributes,frontWiperCatalogueAttributes,frontWiperListingTitle,type WiperSet} from '../src/domain/storefront';
import {getWiperSetPreviewImage} from '../lib/wiper-product-images';
import {wiperCartLines} from '../src/domain/cart';
import {validWiperStockOffer,aggregateInventoryDemand,inventoryAvailability} from '../src/domain/inventory';
import {trustedFrontPair} from '../lib/domain/checkout';
import {catalogueFitmentProduct} from '../src/interface/fitment';
import {inventoryOffer} from '../src/interface/inventory';
import {campaignPrice,blackFriday,christmas} from '../src/domain/campaign';

const single:WiperSet={id:'one',sku:'WPFP0024',slug:'single-front-24',name:'Front Wiper Blade 24″',setType:'front_single',
  driverLengthIn:24,passengerLengthIn:null,rearLengthIn:null,price:27,compareAtPrice:45,active:true,
  commerceStatus:'active',checkoutEnabled:true,purchasable:true,inventoryQuantity:999};
const evidence:WiperEvidence={applicationId:'a',configurationId:'c',driverLengthIn:24,passengerLengthIn:null,
  rearLengthIn:12,frontConnector:null,rearConnector:null,frontBladeCount:1};
const component={sku:single.sku,unitKey:'warehouse:front-blade-24',quantity:1};

test('single front SKU is explicit and cannot be parsed as a two-blade pair',()=>{
  assert.equal(frontWiperListingTitle(single),'Front Wiper Blade 24″');
  assert.equal(getWiperSetPreviewImage(single),'/products/wiper-blade.png');
  for(const length of [18,21,24,26,28]){
    const sku=buildWiperFrontSingleSku(length);
    assert.equal(parseWiperFrontSingleSku(sku),length);
    assert.equal(parseWiperFrontPairSku(sku),null);
  }
  for(const sku of ['WPFP0000','WPFP0008','WPFP0099','WPFP2424','WPFP024','WPFP0024X'])assert.equal(parseWiperFrontSingleSku(sku),null);
  assert.equal(isApprovedWiperSet(single),true);
  assert.equal(isApprovedWiperSet({...single,passengerLengthIn:24}),false);
  assert.equal(isApprovedWiperSet({...single,rearLengthIn:12}),false);
  assert.equal(isApprovedWiperSet({...single,sku:'WPFP2424'}),false);
});

test('single matching requires a verified blade count; incomplete double-front data never qualifies',()=>{
  const product=frontWiperFitmentProduct(single);
  assert.equal(wiperDecision(['a'],product,[evidence]).status,'fits');
  for(const changes of [{frontBladeCount:undefined},{frontBladeCount:null},{frontBladeCount:2},{passengerLengthIn:24},{driverLengthIn:26}]){
    assert.equal(wiperDecision(['a'],product,[{...evidence,...changes}]).status,'not-listed');
  }
  assert.equal(wiperDecision(['a'],{sku:'WPFP2424',category:'wipers',frontPair:[24,24]},[evidence]).status,'not-listed');
  assert.equal(wiperDecision(['a','b'],product,[evidence]).status,'conditional');
  assert.equal(wiperDecision(['a'],product,[evidence,{...evidence,driverLengthIn:26}]).status,'conditional');
  assert.equal(compatibleRearLength(['a'],product,[evidence]),12);
  assert.equal(compatibleRearLength(['a'],product,[evidence,{...evidence,rearLengthIn:14}]),null);
});

test('listing, cart and trusted checkout retain one blade, its reference price and no forged passenger',()=>{
  const attributes=frontWiperCatalogueAttributes(single);
  assert.deepEqual(catalogueFitmentProduct({sku:single.sku,category:'wipers',attributes}),{...frontWiperFitmentProduct(single),positions:undefined,variantId:undefined});
  assert.deepEqual(frontWiperAttributes(single),{driver_length:'24"',front_blade_count:1});
  const [line]=wiperCartLines({pair:single,rear:null,includeRear:false,imageUrl:'',vehicle:null,checkedVehicle:null,status:'not-listed'});
  assert.ok(line);
  assert.equal(line.bundleEligible,false);
  const trusted=trustedFrontPair({...line,price:0.01,sku:'forged',attributes:{...line.attributes,passenger_length:'30"'}},single);
  assert.equal(trusted.price,27);
  assert.equal(trusted.compareAtPrice,45);
  assert.equal(trusted.attributes.passenger_length,undefined);
  assert.equal(trusted.attributes.front_blade_count,1);
  assert.deepEqual(wiperCartLines({pair:{...single,inventoryQuantity:0},rear:null,includeRear:false,imageUrl:'',vehicle:null,checkedVehicle:null,status:'not-listed'}),[]);
});

test('single offer consumes one length unit, combined single and pair demand still aggregates correctly',()=>{
  assert.equal(validWiperStockOffer({sku:single.sku,components:[component]}),true);
  assert.equal(inventoryOffer.safeParse({sku:single.sku,components:[component]}).success,true);
  for(const components of [[],[{...component,quantity:2}],[component,{unitKey:'warehouse:connector:hook',quantity:1}]]){
    assert.equal(validWiperStockOffer({sku:single.sku,components}),false);
  }
  const pair={sku:'WPFP2424',unitKey:component.unitKey,quantity:2};
  assert.deepEqual(aggregateInventoryDemand([{sku:single.sku,quantity:2},{sku:pair.sku,quantity:1}],[component,pair]),[{unitKey:component.unitKey,quantity:4}]);
  const stock={key:component.unitKey,variantId:null,label:'24 inch',onHand:5,reserved:1,revision:0,enabled:true};
  assert.equal(inventoryAvailability([component],[stock]),4);
  assert.equal(inventoryAvailability([pair],[stock]),2);
});

test('40 percent single-blade offer stays NZ$27 from NZ$45 without inheriting the NZ$89 pair reference',()=>{
  assert.equal(campaignPrice(single,blackFriday.start+1).price,27);
  assert.equal(campaignPrice(single,blackFriday.start+1).compareAtPrice,45);
  assert.equal(campaignPrice(single,blackFriday.start-1).price,27);
  assert.equal(campaignPrice(single,blackFriday.end+1).price,27);
  assert.equal(campaignPrice(single,blackFriday.end+1).compareAtPrice,45);
});

test('current NZ$30 single front price reaches cart and trusted checkout without pair discounts',()=>{
  const current={...single,price:30};
  assert.equal(campaignPrice(current,christmas.start+1).price,30);
  assert.equal(campaignPrice(current,christmas.end+1).price,30);
  const [line]=wiperCartLines({pair:current,rear:null,includeRear:false,imageUrl:'',vehicle:null,checkedVehicle:null,status:'not-listed'});
  assert.ok(line);
  assert.equal(line.price,30);
  assert.equal(line.bundleEligible,false);
  const trusted=trustedFrontPair({...line,price:27},current);
  assert.equal(trusted.price,30);
  assert.equal(trusted.compareAtPrice,45);
});
