import type {FinalisedOrder} from '@/lib/domain/orders';
export function confirmationEmailInput(order:FinalisedOrder,eventId:string|null,now:Date){
  return {orderId:order.orderId,emailEventId:eventId,orderNumber:order.orderNumber,email:order.email??'',customerName:order.customerName,
    createdAt:now.toISOString(),currency:order.currency,subtotal:order.subtotal,total:order.total,status:'paid',shippingAddress:order.shippingAddress,billingAddress:order.billingAddress,
    items:order.items.map(item=>({sku:item.sku,productName:item.product_name,qty:item.qty,unitPrice:item.unit_price,lineTotal:item.line_total,attributes:item.attributes})),
    vehicle:order.vehicle?.make&&order.vehicle.model&&order.vehicle.year?{make:String(order.vehicle.make),model:String(order.vehicle.model),year:Number(order.vehicle.year),
      series:optionalString(order.vehicle.series),body:optionalString(order.vehicle.body)}:null};
}
export function newOrderAlertInput(order:FinalisedOrder,eventId:string|null,now:Date){
  const input=confirmationEmailInput(order,eventId,now);
  return {orderId:input.orderId,orderNumber:input.orderNumber,customerEmail:order.email,customerName:input.customerName,createdAt:input.createdAt,
    currency:input.currency,subtotal:input.subtotal,total:input.total,shippingAddress:input.shippingAddress,billingAddress:input.billingAddress,
    emailEventId:eventId,items:input.items,vehicle:input.vehicle};
}
function optionalString(value:unknown){const text=value===null||value===undefined?'':String(value).trim();return text||undefined;}
