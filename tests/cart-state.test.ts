import test from 'node:test';
import assert from 'node:assert/strict';
import {addCartLine,cartLineId,changeCartQuantity,normalizeCartLine,wiperCartLines,type WiperPurchaseSelection} from '../src/domain/cart';
import {decodeStoredCart,decodeSavedCoupon,validateCartCoupon,readCartStorage,writeCartStorage,
  invalidateCheckoutRequest,stableCheckoutRequest} from '../src/interface/cart';
import type {CartItem} from '../src/domain/storefront';
const item:CartItem={productId:'wiper_set',variantId:'set-1',sku:'WPFP1826',name:'Front pair',category:'wiper',
  qty:1,price:49.99,attributes:{driver_length:'26"',passenger_length:'18"'}};

test('wiper cart builder keeps front and rear separate and does not reuse another vehicle match',()=>{
  const vehicle={makeId:'make-1',modelId:'model-1',make:'Toyota',model:'Corolla',year:'2018',applicationId:'ap_00000000000000000001'};
  const input:WiperPurchaseSelection={pair:{id:'pair-1',sku:'WPFP1826',slug:'pair',name:'Pair',setType:'front_pair',
    driverLengthIn:26,passengerLengthIn:18,rearLengthIn:null,price:49.99,compareAtPrice:null,active:true,
    commerceStatus:'active',checkoutEnabled:true,purchasable:true,inventoryQuantity:2},
    rear:{id:'rear-1',slug:'rear',name:'Rear',rearLengthIn:12,price:10,active:true,inventoryQuantity:1},
    includeRear:true,imageUrl:'/pair.png',vehicle,checkedVehicle:vehicle,status:'fits'};
  const lines=wiperCartLines(input);assert.equal(lines.length,2);assert.equal(lines[0]?.attributes.driver_length,'26"');
  assert.equal(lines[0]?.attributes.vehicle_fitment_application_id,vehicle.applicationId);
  assert.equal(lines[1]?.sku,'WPR12');assert.equal(lines[1]?.attributes.vehicle_fitment_status,'not-listed');
  assert.equal(wiperCartLines({...input,rearFits:true})[1]?.attributes.vehicle_fitment_status,'fits');
  assert.equal(wiperCartLines({...input,includeRear:false}).length,1);
  assert.equal(wiperCartLines({...input,rear:null,includeRear:false}).length,1);
  for(const change of [{pair:{...input.pair,purchasable:false}},{pair:{...input.pair,inventoryQuantity:0}},
    {pair:{...input.pair,inventoryQuantity:undefined}},{rear:null},{rear:{...input.rear!,active:false}},
    {rear:{...input.rear!,inventoryQuantity:0}},{rear:{...input.rear!,inventoryQuantity:undefined}}])
    assert.deepEqual(wiperCartLines({...input,...change}),[]);
  const changed=wiperCartLines({...input,vehicle:{...vehicle,applicationId:'ap_00000000000000000002'}});
  assert.equal(changed[0]?.attributes.vehicle_fitment_application_id,undefined);
  assert.equal(changed[0]?.attributes.vehicle_fitment_status,'unavailable');
  assert.equal(changed.length,1,'a rear suggestion from the previous vehicle must not enter the cart');
  assert.equal(wiperCartLines({...input,vehicle:null})[0]?.attributes.vehicle,undefined);
  for(const alternate of [{...vehicle,applicationIds:[vehicle.applicationId,'ap_00000000000000000002']},
    {...vehicle,applicationId:undefined,applicationIds:undefined},{...vehicle,applicationId:'legacy'}]){
    assert.equal(wiperCartLines({...input,vehicle:alternate,checkedVehicle:alternate})[0]?.attributes.vehicle_fitment_application_id,undefined);
  }
  assert.equal(wiperCartLines({...input,vehicle:{...vehicle,applicationIds:[vehicle.applicationId]},status:'conditional'})[0]?.attributes.vehicle_fitment_application_id,undefined);
});

test('cart identity preserves distinct vehicles and stable attribute ordering',()=>{
  assert.equal(cartLineId(item),cartLineId({...item,attributes:{passenger_length:'18"',driver_length:'26"'}}));
  assert.notEqual(cartLineId(item),cartLineId({...item,attributes:{...item.attributes,vehicle_fitment_application_id:'ap_00000000000000000001'}}));
  assert.equal(cartLineId({...item,lineId:'saved-id'}),'saved-id');
  const normalized=normalizeCartLine(item);
  assert.equal(normalized.bundleEligible,true);assert.equal(normalized.bundleCategory,'front-wiper-pair');
  assert.equal(normalized.lineId,cartLineId(item));
  assert.equal(normalizeCartLine({...item,qty:NaN}).qty,1);
  assert.equal(normalizeCartLine({...item,qty:120}).qty,99);
  assert.equal(normalizeCartLine({...item,productId:'bulb',bundleEligible:false,bundleCategory:'custom'}).bundleCategory,'custom');
  assert.equal(normalizeCartLine({...item,productId:'bulb'}).bundleCategory,undefined);
});

test('cart combines identical lines, caps quantities, and retains independent fitments',()=>{
  const first=addCartLine([],item),id=cartLineId(item);
  assert.equal(addCartLine(first,item)[0]?.qty,2);
  assert.equal(addCartLine(first,{...item,qty:99})[0]?.qty,99);
  assert.equal(addCartLine(first,{...item,attributes:{...item.attributes,vehicle:'Another vehicle'}}).length,2);
  assert.equal(changeCartQuantity(first,id,2.9)[0]?.qty,2);
  assert.equal(changeCartQuantity(first,id,-1)[0]?.qty,1);
  assert.equal(changeCartQuantity(first,id,100)[0]?.qty,99);
  assert.equal(changeCartQuantity(first,id,Infinity),first);
  assert.deepEqual(changeCartQuantity(first,'different',2),first);
  const full=Array.from({length:100},(_,i)=>({...item,lineId:`line-${i}`}));
  assert.equal(addCartLine(full,item),full);
});

test('cart restoration rejects corrupt JSON, invalid quantities, and malformed attributes',()=>{
  assert.deepEqual(decodeStoredCart(null),[]);assert.deepEqual(decodeStoredCart('{broken'),[]);
  assert.equal(decodeStoredCart(JSON.stringify([item]))[0]?.lineId,cartLineId(item));
  for(const invalid of [{...item,qty:-1},{...item,price:-1},{...item,attributes:{value:true}}])
    assert.deepEqual(decodeStoredCart(JSON.stringify([invalid])),[]);
  assert.equal(decodeSavedCoupon(null),'');assert.equal(decodeSavedCoupon('{broken'),'');
  assert.equal(decodeSavedCoupon('{"couponCode":5}'),'');
  assert.equal(decodeSavedCoupon('{"couponCode":"SAVE10"}'),'SAVE10');
});

test('coupon API client validates returned discounts instead of trusting response casts',async()=>{
  const transport:typeof fetch=async(_url,init)=>{
    assert.deepEqual(JSON.parse(String(init?.body)),{code:'SAVE10',amount:50});
    return Response.json({code:'SAVE10',discount:10,label:'NZD 10.00 off'});
  };
  assert.equal((await validateCartCoupon('SAVE10',50,undefined,transport)).discount,10);
  await assert.rejects(validateCartCoupon('BAD',50,undefined,async()=>Response.json({error:'Expired'},{status:400})),/Expired/);
  await assert.rejects(validateCartCoupon('BAD',50,undefined,async()=>Response.json({code:'BAD',discount:51,label:'invalid'})),/exceeds/);
  await assert.rejects(validateCartCoupon('BAD',50,undefined,async()=>Response.json({code:'BAD',discount:'10',label:'invalid'})));
});

test('checkout identity survives refresh and changes when the checkout contents change',()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'window');
  const memory=()=>{const values=new Map<string,string>();return {getItem:(key:string)=>values.get(key)??null,
    setItem:(key:string,value:string)=>{values.set(key,value);},removeItem:(key:string)=>{values.delete(key);}};};
  const localStorage=memory(),sessionStorage=memory();
  Object.defineProperty(globalThis,'window',{configurable:true,value:{localStorage,sessionStorage}});
  try{
    writeCartStorage('example','saved');assert.equal(readCartStorage('example'),'saved');
    writeCartStorage('example',null);assert.equal(readCartStorage('example'),null);
    const first=stableCheckoutRequest('first');assert.equal(stableCheckoutRequest('first'),first);
    assert.equal(stableCheckoutRequest(),first);assert.notEqual(stableCheckoutRequest('second'),first);
    invalidateCheckoutRequest();assert.equal(sessionStorage.getItem('nexauto-checkout-request-id'),null);
    Object.defineProperty(globalThis,'window',{configurable:true,get:()=>{throw Error('blocked storage');}});
    assert.equal(readCartStorage('blocked'),null);assert.doesNotThrow(()=>writeCartStorage('blocked','value'));
  }finally{if(original)Object.defineProperty(globalThis,'window',original);else Reflect.deleteProperty(globalThis,'window');}
});
