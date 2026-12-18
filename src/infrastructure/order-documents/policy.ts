import {emptyOrderDocuments,stripeDocumentUrl,type CustomerOrderPayment} from '../../domain/account-orders';
import type {StripeOrderInvoice,StripeOrderIntent} from './stripe-rows';

export function assertPaymentMatches(payment:CustomerOrderPayment,amount:number|null,currency:string|null,orderId?:string){
  if(amount!==payment.totalMinor||currency?.toLowerCase()!==payment.currency.toLowerCase()||(orderId&&orderId!==payment.orderId)){
    throw new Error('Order payment reference does not match.');
  }
}
export function invoiceDocuments(invoice:StripeOrderInvoice,payment:CustomerOrderPayment){
  assertPaymentMatches(payment,invoice.amount_paid,invoice.currency,invoice.metadata.order_id);
  if(invoice.status!=='paid')return emptyOrderDocuments();
  return {invoiceUrl:stripeDocumentUrl(invoice.hosted_invoice_url,'invoice'),invoicePdfUrl:stripeDocumentUrl(invoice.invoice_pdf,'pdf'),receiptUrl:null};
}
export function intentDocuments(intent:StripeOrderIntent,payment:CustomerOrderPayment){
  assertPaymentMatches(payment,intent.amount_received,intent.currency,intent.metadata.order_id);
  if(payment.paymentIntentId&&intent.id!==payment.paymentIntentId)throw new Error('Order payment intent does not match.');
  const charge=intent.latest_charge;
  if(intent.status!=='succeeded'||!charge)return emptyOrderDocuments();
  if(typeof charge==='string')throw new Error('Expanded payment receipt is unavailable.');
  const id=typeof charge.payment_intent==='string'?charge.payment_intent:charge.payment_intent?.id;
  if(id!==intent.id)throw new Error('Order payment charge does not match.');
  return {invoiceUrl:null,invoicePdfUrl:null,receiptUrl:charge.paid?stripeDocumentUrl(charge.receipt_url,'receipt'):null};
}
