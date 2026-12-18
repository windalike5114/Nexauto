import { fitmentMessage } from '@/src/interface/fitment';
import type { CartItem } from '@/src/domain/storefront';
/** This is the per-line snapshot; checkout revalidates it on the server. */
export function SavedLineFitment({ item }: {
    item: CartItem;
}) {
    if (typeof item.attributes.vehicle_selection !== 'string')
        return null;
    const status = String(item.attributes.vehicle_fitment_status ?? 'not-listed');
    const condition = item.attributes.vehicle_fitment_condition;
    return <div className="mt-2 text-xs leading-5 text-steel">
    <p>Compatibility when added: {fitmentMessage(status, true, true)}</p>
    {status === 'conditional' && typeof condition === 'string' && condition ? <p>{condition}</p> : null}
    <p>Compatibility will be checked again before payment.</p>
  </div>;
}
