import type {OrderTotals} from '@/lib/domain/pricing';
import {formatMoney} from '../format';

export function cartDrawerAmounts(totals:OrderTotals){
  // Show the deduction reflected in the existing payable total, including its zero floor.
  const discount=Math.max(0,Math.round((totals.subtotal+totals.shipping-totals.grandTotal)*100)/100);
  return {subtotal:formatMoney(totals.subtotal),discount:discount>0?formatMoney(discount):null,
    shipping:totals.shippingPending?'Calculated at checkout':totals.shipping===0?'FREE':formatMoney(totals.shipping),total:formatMoney(totals.grandTotal),gst:formatMoney(totals.gstIncluded)};
}
