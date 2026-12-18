import Link from 'next/link';
import type {CheckoutCompletionState,CheckoutReceiptOrder,ReceiptPaymentSession} from '@/lib/domain/checkout';
import {formatMoney} from '@/src/interface/format';
import {CheckoutCompletion} from './completion';

function OrderDetails({order,session}:{order:CheckoutReceiptOrder;session:ReceiptPaymentSession|null}){
  return <div className="mt-6 rounded border border-black/10 bg-zinc-50 p-4 text-left">
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div><p className="text-xs font-black uppercase tracking-[0.14em] text-steel">Order number</p>
        <p className="mt-1 text-lg font-black">{order.orderNumber??'Allocating order number...'}</p></div>
      <span className="rounded bg-white px-3 py-1 text-xs font-black uppercase tracking-[0.12em] text-steel">{order.status}</span>
    </div>
    <div className="mt-4 grid gap-3 text-sm font-bold text-steel sm:grid-cols-2">
      <p>Total: <span className="font-black text-ink">{formatMoney(order.subtotal)}</span></p>
      <p>Email: <span className="font-black text-ink">{order.email??session?.customerEmail??''}</span></p>
    </div>
    {session?.invoiceUrl?<a href={session.invoiceUrl} className="mt-4 inline-flex rounded bg-white px-4 py-2 text-sm font-black text-ink ring-1 ring-black/10 hover:ring-ink">View Stripe invoice</a>:null}
  </div>;
}
function CompletionDetails({state}:{state:CheckoutCompletionState}){
  const {paymentConfirmed,order,session,signedIn}=state;
  return <>
    {order?<OrderDetails order={order} session={session}/>:<p className="mt-5 rounded border border-amber-200 bg-amber-50 p-3 text-sm font-bold text-amber-900">
      {paymentConfirmed?'Payment received · Preparing order details':'We could not confirm your payment. Your cart has been kept. If you have already paid, please check again shortly or contact us before paying again.'}
    </p>}
    {paymentConfirmed?<CheckoutCompletion paymentConfirmed={paymentConfirmed} customerEmail={order?.email??session?.customerEmail??''}
      customerName={order?.customerName??session?.customerName??''} signedIn={signedIn}/>
      :<Link href="/contact" className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded border border-black/10 px-5 py-3 font-black sm:w-auto">Contact us</Link>}
  </>;
}
export function CheckoutReceipt({state}:{state:CheckoutCompletionState}){
  return <main className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6 lg:px-8">
    <div className="rounded-lg border border-black/10 bg-white p-8 shadow-panel">
      <h1 className="text-3xl font-black sm:text-4xl">{state.paymentConfirmed?'Payment confirmed':'Awaiting payment confirmation'}</h1>
      <CompletionDetails state={state}/>
      <Link href="/shop" className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded bg-ink px-5 py-3 font-black text-white sm:w-auto">Keep shopping</Link>
    </div>
  </main>;
}
