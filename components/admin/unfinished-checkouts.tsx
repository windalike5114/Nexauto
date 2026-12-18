import type {CheckoutProgress} from '@/src/domain/checkout-progress';

export function UnfinishedCheckouts({progress}: {progress: CheckoutProgress[] | null}) {
  return <section className="mt-6 rounded-xl border border-black/10 bg-white p-5 sm:p-6">
    <h2 className="text-xl font-bold">Unfinished checkouts</h2>
    {progress === null ? <p role="alert" className="mt-4 text-sm text-signal">Saved checkout details are temporarily unavailable.</p>
      : progress.length ? <div className="mt-4 divide-y divide-black/10">{progress.map(row => <ProgressRow key={`${row.email}:${row.updatedAt}`} progress={row}/>)}</div>
        : <p className="mt-4 text-sm text-steel">No saved unfinished checkouts.</p>}
  </section>;
}

function ProgressRow({progress}: {progress: CheckoutProgress}) {
  const address = progress.delivery?.shippingAddress;
  const updated = new Date(progress.updatedAt).toLocaleString('en-NZ', {timeZone: 'Pacific/Auckland',
    day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit'});
  return <details className="py-4">
    <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-3">
      <span className="min-w-0 break-all font-semibold">{progress.email}</span>
      <span className="text-sm text-steel">{address ? 'Delivery saved' : 'Email saved'} · {updated} NZ time</span>
    </summary>
    <div className="mt-3 grid gap-4 text-sm sm:grid-cols-2">
      <ul className="space-y-2">{progress.items.map((item, index) => <li key={`${item.sku}:${index}`}>
        <span className="font-medium">{item.name}</span><p className="text-steel">{item.sku} · Qty {item.qty}</p>
      </li>)}</ul>
      {address ? <address className="space-y-1 not-italic">
        <p>{address.recipientName}</p><p>{address.phone}</p><p>{[address.line1, address.line2, address.suburb, address.city, address.postcode].filter(Boolean).join(', ')}</p>
        {address.addressType ? <p>{address.addressType === 'commercial' ? 'Commercial address' : 'Residential address'}</p> : null}
        {address.signatureRequired ? <p>Signature required on delivery</p> : null}
        {address.deliveryNotes ? <p>{address.deliveryNotes}</p> : null}
      </address> : null}
    </div>
  </details>;
}
