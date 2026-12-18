import type {FinalisableOrder} from '@/lib/domain/orders';
import type {Result} from '@/src/domain/result';
import type {StripeCheckoutSessionLike} from './command';
import {WebhookApplicationError} from './errors';

export function paymentIntentId(session:StripeCheckoutSessionLike){return typeof session.payment_intent==='string'?session.payment_intent:session.payment_intent?.id??null;}
export function reconcilePaidSession(order:FinalisableOrder,session:StripeCheckoutSessionLike,stripeEventId:string):Result<void,WebhookApplicationError>{
  const context={orderId:order.id,stripeEventId,stripeSessionId:session.id};
  if(session.status!=='complete'||order.status==='refunded'||(['cancelled','failed'].includes(order.status)&&!['released','review'].includes(order.inventoryState??''))
    ||(order.stripeSessionId&&order.stripeSessionId!==session.id)||(order.stripePaymentIntentId&&order.stripePaymentIntentId!==paymentIntentId(session))
    ||(session.metadata?.order_id&&session.metadata.order_id!==order.id))return {ok:false,error:new WebhookApplicationError('WEBHOOK_RECONCILIATION_ERROR','Payment identifiers or order state do not match.',false,context)};
  if(session.currency?.toLowerCase()!==order.currency.toLowerCase())return {ok:false,error:new WebhookApplicationError('WEBHOOK_CURRENCY_MISMATCH','Stripe currency does not match internal order currency.',false,
    {...context,expectedCurrency:order.currency,receivedCurrency:session.currency})};
  const expectedAmount=Math.round(order.subtotal*100),receivedAmount=Number(session.amount_total??0);
  if(expectedAmount!==receivedAmount)return {ok:false,error:new WebhookApplicationError('WEBHOOK_AMOUNT_MISMATCH','Stripe paid amount does not match internal order total.',false,
    {...context,expectedAmount,receivedAmount,currency:order.currency})};
  return {ok:true,value:undefined};
}
export function invoiceSnapshot(invoice:StripeCheckoutSessionLike['invoice']){
  if(!invoice)return null;
  return typeof invoice==='string'?{id:invoice,hostedInvoiceUrl:null}:{id:invoice.id??null,hostedInvoiceUrl:invoice.hosted_invoice_url??null};
}
export function sourceLineKeys(snapshot:import('@/lib/domain/orders').PendingOrderSnapshot){
  return (snapshot.items??[]).map((item,index)=>String(item.source_line_key??item.attributes?.finalisation_line_key??item.attributes?.source_line_key??`line-${index}-${item.sku}`));
}
