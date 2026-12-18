import { isLooseUuid,isVehicleCatalogApplicationId } from '../../domain/identity';
import type { CheckoutDraft,CheckoutDraftItem,CheckoutDraftSource } from '../../domain/checkout';
type Item=CheckoutDraftItem;
function lineAmounts(item:Item) {
  const subtotalMinor=Math.round(item.price*100)*item.cartItem.qty;
  const totalMinor=Math.round((item.checkoutLineTotal??item.price*item.cartItem.qty)*100);
  return {line_subtotal:subtotalMinor/100,line_discount:(subtotalMinor-totalMinor)/100,line_total:totalMinor/100};
}
function itemRow(item:Item,index:number) {
  const key=item.cartItem.lineId || ['line',index,item.productId,item.id,item.sku].join(':');
  const application=item.attributes.vehicle_fitment_application_id;
  return {product_id:isLooseUuid(item.productId)?item.productId:null,
    variant_id:!['wiper_set','wiper_rear_addon'].includes(item.productId)&&isLooseUuid(item.id)?item.id:null,
    sku:item.sku,product_name:item.name,qty:item.cartItem.qty,
    attributes:{...item.attributes,logical_product_id:item.productId,logical_variant_id:item.id,bundle_discount:item.bundleDiscount??0,finalisation_line_key:key},
    unit_price:Math.round(((item.checkoutLineTotal??item.price*item.cartItem.qty)/item.cartItem.qty)*100)/100,
    ...lineAmounts(item),
    source_line_key:key,vehicle_catalog_application_id:typeof application==='string'&&isVehicleCatalogApplicationId(application)?application:null,
    wiper_set_id:item.productId==='wiper_set'&&isLooseUuid(item.id)?item.id:null,
    vehicle_snapshot:vehicleSnapshot(item),product_snapshot:{product_id:item.productId,variant_id:item.id,sku:item.sku,name:item.name,category:item.cartItem.category,attributes:item.attributes,
      ...(item.wiperSnapshot?{wiper_connectors:item.wiperSnapshot}:{})}};
}
function vehicleSnapshot(item:Item) {
  const details=item.vehicleSnapshot;
  return {make:details?.make??item.attributes.vehicle_make??null,model:details?.model??item.attributes.vehicle_model??null,year:details?.year??item.attributes.vehicle_year??null,
    series:details?.series??null,engine:details?.engine??null,variant:details?.variant??null,selection:details??null,
    body_chassis:item.attributes.vehicle_body_chassis??item.attributes.vehicle_body??null,
    label:item.attributes.vehicle??null,driver_length:item.attributes.driver_length??null,passenger_length:item.attributes.passenger_length??null,rear_length:item.attributes.rear_length??null};
}
export function buildCheckoutDraft(input:CheckoutDraftSource,payment:unknown):CheckoutDraft {
  const items=input.items.map(itemRow);
  const snapshots=items.map((row,index)=>({...row,product_id:input.items[index]?.productId,variant_id:input.items[index]?.id,bundle_discount:input.items[index]?.bundleDiscount??0,...(input.items[index]?.campaignDiscount?{campaign_discount:input.items[index]?.campaignDiscount}:{})}));
  const snapshot={checkout_version:input.pricing.checkoutVersion,pricing_version:input.pricing.pricingVersion,checkout_request_id:input.checkoutRequestId,
    shipping_address:input.shippingAddress,billing_address:input.billingAddress??input.shippingAddress,items:snapshots,vehicle:input.vehicle,pricing:input.pricing,reward_state:input.rewardState,checkout_state:'pending_stripe_payment'};
  const order={email:input.customerEmail,customer_name:input.shippingAddress.recipientName,shipping_address:input.shippingAddress,items_snapshot:snapshot,
    checkout_version:input.pricing.checkoutVersion,pricing_version:input.pricing.pricingVersion,pricing_snapshot:input.pricing,reward_state:input.rewardState,
    subtotal:input.pricing.finalSubtotal,currency:input.currency,status:'pending'};
  const v=input.vehicle;
  const vehicle=v?.a&&v.make&&v.model&&v.year?{vehicle_catalog_application_id:v.k==='canonical'&&isVehicleCatalogApplicationId(String(v.a))?v.a:null,make_snapshot:String(v.make),model_snapshot:String(v.model),year:Number(v.year)}:null;
  return {orderJson:JSON.stringify(order),itemsJson:JSON.stringify(items),vehicleJson:vehicle?JSON.stringify(vehicle):null,paymentJson:JSON.stringify(payment)};
}
