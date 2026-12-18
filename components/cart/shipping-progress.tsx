import type {OrderTotals} from '@/lib/domain/pricing';
import {formatMoney} from '@/src/interface/format';

export function ShippingProgress({totals}: {totals: OrderTotals}) {
  if (totals.shippingRemaining === undefined) return null;
  return <div className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-950" role="status">
    {totals.shippingRemaining > 0
      ? <p>Add {formatMoney(totals.shippingRemaining)} for free NZ shipping.</p>
      : <p>Free NZ shipping unlocked.</p>}
  </div>;
}
