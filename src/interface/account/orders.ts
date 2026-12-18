import type {AccountOrderData} from '../../domain/account';
type Status={label:string;description:string};
const paymentStatuses:Record<string,Status>={
  cancelled:{label:'Cancelled',description:'This order has been cancelled.'},
  refunded:{label:'Refunded',description:'This order has been refunded.'},
  failed:{label:'Payment failed',description:'Payment was not completed for this order.'},
  pending:{label:'Order placed',description:'We are waiting for payment confirmation.'},
};
const fulfillmentStatuses:Record<string,Status>={
  fulfilled:{label:'Delivered',description:'This order has been marked as completed.'},
  packed:{label:'Shipped',description:'Your order has been packed and is ready for delivery or dispatch.'},
  selected:{label:'Preparing order',description:'Your order is being prepared.'},
};
export function presentAccountOrder(order:AccountOrderData){
  const status=paymentStatuses[order.paymentStatus]??fulfillmentStatuses[order.fulfillmentStatus??'']??{
    label:'Order placed',description:'Payment has been received and your order is waiting to be prepared.',
  };
  return {id:order.id,orderNumber:order.orderNumber??'Order processing',orderDate:order.createdAt,status:status.label,
    paymentStatus:order.paymentStatus,fulfillmentStatus:order.fulfillmentStatus,statusDescription:status.description,
    vehicle:order.vehicle?`${order.vehicle.make} ${order.vehicle.model} ${order.vehicle.year}`:null,
    products:order.items.map(item=>`${item.name} x${item.quantity}`),total:order.total};
}
