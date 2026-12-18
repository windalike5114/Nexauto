'use client';
import { SavedDeliveryEditor } from './delivery-editor';
import type { SavedCheckoutModel } from './use-saved-checkout';

export function SavedDeliveryCard({ model }: { model: SavedCheckoutModel }) {
  const address = model.order.shippingAddress;
  return <section className="rounded-xl border border-black/10 bg-white p-6">
    <div className="flex items-center justify-between gap-4">
      <h2 className="text-xl font-bold">Delivery details</h2>
      {!model.editing ? <button onClick={model.edit} className="rounded px-2 py-1 text-sm font-semibold text-signal underline">Edit</button> : null}
    </div>
    {model.editing ? <SavedDeliveryEditor address={address} pending={model.pending} error={model.error} save={model.save} cancel={model.cancel} /> : <>
      <p className="mt-5 font-semibold">{address.recipientName}</p>
      <address className="mt-2 space-y-1 not-italic text-steel">
        <p>{address.line1}</p>{address.line2 ? <p>{address.line2}</p> : null}
        {address.suburb ? <p>{address.suburb}</p> : null}
        <p>{address.city} {address.postcode}</p><p>New Zealand</p>
      </address>
      <div className="mt-5 space-y-1 border-t border-black/10 pt-5 text-sm text-steel">
        <p className="break-all">{model.order.email}</p><p>{address.phone}</p>
      </div>
      {address.deliveryNotes ? <p className="mt-5 whitespace-pre-wrap text-sm text-steel">{address.deliveryNotes}</p> : null}
    </>}
    {model.saved ? <p role="status" className="mt-5 text-sm text-emerald-700">Delivery details saved.</p> : null}
  </section>;
}
