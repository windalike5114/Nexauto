import type Stripe from 'stripe';
import {emptyOrderDocuments,type CustomerOrderDocumentProvider,type CustomerOrderPayment} from '../../domain/account-orders';
import {sessionRow,invoiceRow,intentRow,referenceId} from './stripe-rows';
import {assertPaymentMatches,invoiceDocuments,intentDocuments} from './policy';

async function sessionDocuments(stripe:Stripe,payment:CustomerOrderPayment){
  const session=sessionRow.parse(await stripe.checkout.sessions.retrieve(payment.sessionId??'',{expand:['invoice','payment_intent.latest_charge']}));
  if(session.id!==payment.sessionId)throw new Error('Order checkout session does not match.');
  assertPaymentMatches(payment,session.amount_total,session.currency,session.metadata.order_id);
  const email=session.customer_details?.email??session.customer_email;
  if(email&&payment.email&&email.trim().toLowerCase()!==payment.email.trim().toLowerCase())throw new Error('Order checkout customer does not match.');
  if(session.payment_status!=='paid')return emptyOrderDocuments();
  const intentId=referenceId(session.payment_intent),invoiceId=referenceId(session.invoice);
  if(payment.paymentIntentId&&intentId!==payment.paymentIntentId)throw new Error('Order checkout payment does not match.');
  if(payment.invoiceId&&invoiceId!==payment.invoiceId)throw new Error('Order checkout invoice does not match.');
  if(session.invoice){
    const invoice=typeof session.invoice==='string'?invoiceRow.parse(await stripe.invoices.retrieve(session.invoice)):session.invoice;
    if(invoice.id!==invoiceId)throw new Error('Retrieved order invoice does not match.');
    const documents=invoiceDocuments(invoice,payment);
    if(documents.invoiceUrl||documents.invoicePdfUrl)return documents;
  }
  if(!session.payment_intent)return emptyOrderDocuments();
  const intent=typeof session.payment_intent==='string'?intentRow.parse(await stripe.paymentIntents.retrieve(session.payment_intent,{expand:['latest_charge']})):session.payment_intent;
  if(intent.id!==intentId)throw new Error('Retrieved order payment does not match.');
  return intentDocuments(intent,payment);
}
export function makeStripeOrderDocumentProvider(payments:()=>Stripe):CustomerOrderDocumentProvider{
  return {async read(payment){
    if(payment.sessionId)return sessionDocuments(payments(),payment);
    if(payment.paymentIntentId){
      const intent=intentRow.parse(await payments().paymentIntents.retrieve(payment.paymentIntentId,{expand:['latest_charge']}));
      return intentDocuments(intent,payment);
    }
    if(payment.invoiceId){
      const invoice=invoiceRow.parse(await payments().invoices.retrieve(payment.invoiceId));
      if(invoice.id!==payment.invoiceId||invoice.metadata.order_id!==payment.orderId)throw new Error('Order invoice does not match.');
      return invoiceDocuments(invoice,payment);
    }
    return emptyOrderDocuments();
  }};
}
