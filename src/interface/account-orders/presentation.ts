import type {CustomerOrderDetail} from '../../domain/account-orders';
export function orderMoney(value:number,currency:string){
  return new Intl.NumberFormat('en-NZ',{style:'currency',currency}).format(value);
}
export function orderProgress(order:CustomerOrderDetail){
  if(order.paymentStatus==='refunded')return 'Payment refunded';
  if(order.paymentStatus==='cancelled')return 'Order cancelled';
  if(order.paymentStatus==='failed')return 'Payment failed';
  if(order.paymentStatus!=='paid')return 'Awaiting payment confirmation';
  if(order.preparation.length&&order.preparation.every(status=>status==='fulfilled'))return 'Order preparation complete';
  if(order.preparation.some(status=>status==='packed'))return 'Packed for dispatch';
  if(order.preparation.some(status=>status==='selected'))return 'Preparing order';
  return 'Payment received · Awaiting dispatch';
}
export function reorderProductHref(sku:string){return {pathname:'/shop',query:{q:sku}};}
