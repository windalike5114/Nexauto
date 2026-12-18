import type {ReconciliationOrder,ReconciliationStripeSession} from './ports';
import type {PaymentReconciliationResult} from './result';
export function compareOrderPayment(order:ReconciliationOrder,session:ReconciliationStripeSession):PaymentReconciliationResult {
  const expectedAmountMinor=Math.round(order.subtotal*100),expectedCurrency=order.currency.toLowerCase(),stripeCurrency=session.currency?.toLowerCase()??null;
  const common={orderId:order.id,stripeSessionId:session.id,expectedAmountMinor,stripeAmountMinor:session.amountTotalMinor,expectedCurrency,stripeCurrency,
    internalStatus:order.status,stripePaymentStatus:session.paymentStatus,stripeCheckoutStatus:session.status};
  if(session.id!==order.stripeSessionId||(order.stripePaymentIntentId&&session.paymentIntentId!==order.stripePaymentIntentId))
    return {...common,status:'mismatch',reason:'Stripe payment identifiers do not match the internal order.'};
  if(session.status==='expired')return {...common,status:'expired'};
  if(session.paymentStatus!=='paid')return {...common,status:order.status==='paid'?'mismatch':'pending'};
  if(session.amountTotalMinor!==expectedAmountMinor||stripeCurrency!==expectedCurrency)return {...common,status:'mismatch',reason:'Stripe amount or currency does not match the internal order.'};
  if(session.status!=='complete')return {...common,status:'manual_review_required',reason:'Stripe payment session is not complete.'};
  if(order.status!=='paid')return {...common,status:'manual_review_required',reason:'Stripe is paid but internal order is not finalised.'};
  return {...common,status:'matched'};
}
