import test from 'node:test';
import assert from 'node:assert/strict';
import {z} from 'zod';
import {snapshotWiperConnectors} from '../src/domain/checkout';
import type {WiperEvidence} from '../src/domain/fitment';
import {prepareCheckout} from '../lib/application/checkout/create-checkout-session';
import type {CheckoutServiceDependencies} from '../lib/domain/checkout';
import type {CartItem} from '../src/domain/storefront';
import type {VehicleApplication,VehicleContext} from '../src/domain/vehicle';
import {buildCheckoutDraft} from '../src/infrastructure/checkout';
import {vehicleCartAttributes} from '../lib/domain/cart';
import {decodeCartSelection} from '../src/interface/commerce-validation';
import {success} from './helpers/result';

const id='ap_00000000000000000001',other='ap_00000000000000000002';
function evidence(patch:Partial<WiperEvidence>={}):WiperEvidence {
  return {applicationId:id,configurationId:'configuration-1',driverLengthIn:26,passengerLengthIn:16,rearLengthIn:12,
    frontConnector:'2',rearConnector:'R1',...patch};
}

test('front pair freezes server connector and actual driver orientation independently of small-first SKU',()=>{
  const row=evidence(),snapshot=snapshotWiperConnectors('WPFP1626',[id],[row]);
  assert.equal(snapshot?.status,'selected');assert.equal(snapshot.driverConnector,'2');assert.equal(snapshot.passengerConnector,'2');
  assert.equal(snapshot.rearConnector,null);assert.equal(snapshot.driverLengthIn,26);assert.equal(snapshot.passengerLengthIn,16);
  row.frontConnector='7';assert.equal(snapshot.driverConnector,'2');
});

test('single front and rear purchases snapshot only their own purchased positions',()=>{
  const single=snapshotWiperConnectors('WPFP0026',[id],[evidence({passengerLengthIn:null,frontBladeCount:1})]);
  assert.equal(single?.position,'front_single');assert.equal(single?.status,'selected');assert.equal(single?.passengerConnector,null);
  assert.equal(single?.passengerLengthIn,null);assert.equal(single?.rearLengthIn,null);
  const rear=snapshotWiperConnectors('WPR12',[id],[evidence()]);
  assert.equal(rear?.status,'selected');assert.equal(rear?.rearConnector,'R1');assert.equal(rear?.driverConnector,null);assert.equal(rear?.rearLengthIn,12);
});

test('manual purchase and incomplete or mismatched vehicle evidence remain unconfirmed',()=>{
  assert.equal(snapshotWiperConnectors('WPFP1626',[],[])?.reason,'vehicle_not_selected');
  assert.equal(snapshotWiperConnectors('WPFP1626',[],[])?.driverLengthIn,16);
  assert.equal(snapshotWiperConnectors('WPFP1626',[],[])?.passengerLengthIn,26);
  assert.equal(snapshotWiperConnectors('WPFP0026',[],[])?.driverLengthIn,26);
  assert.equal(snapshotWiperConnectors('WPR12',[],[])?.rearLengthIn,12);
  for(const rows of [[],[evidence({applicationId:other})],[evidence({driverLengthIn:24})],[evidence({passengerLengthIn:null})]]){
    const result=snapshotWiperConnectors('WPFP1626',[id],rows);
    assert.equal(result?.status,'pending');assert.equal(result?.driverConnector,null);
  }
  assert.equal(snapshotWiperConnectors('WPFP0026',[id],[evidence()])?.status,'pending');
  assert.equal(snapshotWiperConnectors('WPR12',[id],[evidence({rearLengthIn:null})])?.status,'pending');
});

test('range confirmation requires complete coverage and one shared connector/position configuration',()=>{
  const rows=[evidence(),evidence({applicationId:other,configurationId:'configuration-2',frontConnector:' 2 '})];
  const snapshot=snapshotWiperConnectors('WPFP1626',[other,id,id],rows);
  assert.equal(snapshot?.status,'selected');assert.deepEqual(snapshot.applicationIds,[id,other]);
  assert.deepEqual(snapshot.configurationIds,['configuration-1','configuration-2']);
  assert.equal(snapshotWiperConnectors('WPFP1626',[id,other],[evidence()])?.status,'pending');
  for(const patch of [{frontConnector:'7'},{driverLengthIn:16,passengerLengthIn:26}]){
    const conflict=snapshotWiperConnectors('WPFP1626',[id,other],[evidence(),evidence({applicationId:other,...patch})]);
    assert.equal(conflict?.status,'issue');assert.equal(conflict.driverConnector,null);
  }
});

test('conflicting publications, absent connectors and placeholders cannot become confirmed',()=>{
  assert.equal(snapshotWiperConnectors('WPFP1626',[id],[evidence(),evidence({driverLengthIn:24})])?.status,'issue');
  for(const code of [null,'','  ','unknown','n/a','TBC','-','?','x'.repeat(121)]){
    const snapshot=snapshotWiperConnectors('WPFP1626',[id],[evidence({frontConnector:code})]);
    assert.equal(snapshot?.status,'pending');assert.equal(snapshot?.reason,'connector_missing');assert.equal(snapshot?.driverConnector,null);
  }
  assert.equal(snapshotWiperConnectors('WPR12',[id],[evidence({rearConnector:null})])?.reason,'connector_missing');
  assert.equal(snapshotWiperConnectors('WPR12',[id,other],[evidence(),evidence({applicationId:other,rearConnector:'R2'})])?.status,'issue');
});

test('non-wiper and invalid SKU shapes are excluded from connector materialisation',()=>{
  for(const sku of ['NBL5010','WPFP0000','WPFP4126','WPFP1641','WPR0','WPR41','WPFP16260','OTHER'])
    assert.equal(snapshotWiperConnectors(sku,[id],[evidence()]),null);
});

const vehicle:VehicleContext={makeId:'mk_00000000000000000001',modelId:'md_00000000000000000001',make:'HONDA',model:'CIVIC',year:'2015',applicationId:id,applicationIds:[id]};
const application:VehicleApplication={id,seriesId:'series',seriesName:'FK2',powertrainId:'engine',engine:'1.8L',variantId:'variant',variantName:'Hatch',bodyStyle:'Hatchback',driveType:'FWD',vehicleClass:'Passenger'};
function dependencies():CheckoutServiceDependencies {
  return {selections:{decode:decodeCartSelection,async resolve(){return {vehicle,applications:[application],entries:[{sku:'WPFP1626',status:'fits'}],wipers:[evidence()]};}},
    products:{async loadTrustedCartItems(items){return items.map(item=>({...item,price:89,attributes:{driver_length:'16"',passenger_length:'26"'}}));}},
    customers:{async hasExistingOrders(){return false;}},coupons:{async resolveCoupon(){return null;}},
    orders:{async createPendingOrder(){throw Error('Unexpected write');},async attachStripeSession(){throw Error('Unexpected write');},async markCheckoutSessionFailed(){throw Error('Unexpected write');}},
    payments:{async createCheckoutSession(){throw Error('Unexpected payment');}},logger:{info(){},error(){}}};
}
function line(selected=true):CartItem {
  return {productId:'wiper_set',variantId:'11111111-1111-4111-8111-111111111111',sku:'WPFP1626',name:'Pair',category:'wiper',price:89,qty:1,
    attributes:{...(selected?vehicleCartAttributes(vehicle):{}),driver_connector:'FORGED',wiper_connectors:'FORGED'}};
}
test('checkout freezes authoritative connectors into draft/product snapshot and excludes them from payment payload',async()=>{
  const prepared=success(await prepareCheckout({checkoutRequestId:'connectors-test',items:[line(),line(false)],customer:{email:'synthetic@example.invalid',userId:null},siteUrl:'https://example.test',
    shippingAddress:{recipientName:'Synthetic',phone:'0210000000',line1:'1 Example Road',city:'Auckland',postcode:'1010',country:'NZ',source:'manual'}},dependencies()));
  assert.equal(prepared.pendingOrderInput.items[0]?.wiperSnapshot?.driverConnector,'2');
  assert.equal(prepared.pendingOrderInput.items[1]?.wiperSnapshot?.status,'pending');
  assert.ok(prepared.paymentInput.items.every(item=>item.wiperSnapshot===undefined));
  const draft=buildCheckoutDraft(prepared.pendingOrderInput,prepared.paymentInput);
  const rows=z.array(z.object({product_snapshot:z.object({wiper_connectors:z.object({driverConnector:z.string().nullable(),status:z.string()})})})).parse(JSON.parse(draft.itemsJson));
  assert.equal(rows[0]?.product_snapshot.wiper_connectors.driverConnector,'2');
  assert.equal(rows[1]?.product_snapshot.wiper_connectors.status,'pending');
  const order=z.object({items_snapshot:z.object({items:z.array(z.object({product_snapshot:z.record(z.string(),z.unknown())}))})}).parse(JSON.parse(draft.orderJson));
  assert.deepEqual(order.items_snapshot.items[0]?.product_snapshot,JSON.parse(draft.itemsJson)[0].product_snapshot);
});
