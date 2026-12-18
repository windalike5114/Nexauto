import {ShippingProgress} from './shipping-progress';
import {cartDrawerAmounts} from '@/src/interface/cart';
import type {CartModel} from './model';

export function CartDrawerSummary({totals}:{totals:CartModel['totals']}){
  const values=cartDrawerAmounts(totals);
  return <section aria-label="Order summary" className="mt-5 text-sm font-bold text-steel">
    <ShippingProgress totals={totals}/>
    <dl className="space-y-2">
      <div className="flex justify-between gap-3"><dt>Subtotal</dt><dd>{values.subtotal}</dd></div>
      {values.discount?<div className="flex justify-between gap-3"><dt>Discount</dt><dd>−{values.discount}</dd></div>:null}
      <div className="flex justify-between gap-3"><dt>Shipping</dt><dd>{values.shipping}</dd></div>
      <div className="flex justify-between gap-3 border-t border-black/10 pt-3 text-lg font-black text-ink"><dt>{totals.shippingPending?"Total before shipping":"Total"}</dt><dd>{values.total}</dd></div>
    </dl>
  </section>;
}
