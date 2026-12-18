'use client';
import type {CheckoutShippingAddress} from '@/lib/domain/checkout';

type AddressType = NonNullable<CheckoutShippingAddress['addressType']>;
type AddressTypeProps = {value?: AddressType; change?: (value: AddressType) => void};

export function DeliveryAddressType({value = 'residential', change}: AddressTypeProps) {
  return <fieldset className="min-w-0">
    <legend className="mb-2 text-sm font-semibold text-ink">Address type</legend>
    <div className="grid grid-cols-2 gap-3">{(['residential', 'commercial'] satisfies AddressType[]).map(type =>
      <label key={type} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-zinc-300 px-3 text-sm font-medium text-ink has-[:checked]:border-ink has-[:checked]:bg-zinc-50">
        <input type="radio" name="addressType" value={type} className="h-4 w-4 shrink-0 accent-ink"
          {...(change ? {checked: value === type, onChange: () => change(type)} : {defaultChecked: value === type})}/>
        {type === 'commercial' ? 'Commercial' : 'Residential'}
      </label>)}</div>
  </fieldset>;
}

export function DeliverySignature({value = false, change}: {value?: boolean; change?: (value: boolean) => void}) {
  return <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium text-ink">
    <input type="checkbox" name="signatureRequired" value="on" className="h-4 w-4 shrink-0 accent-ink"
      {...(change ? {checked: value, onChange: (event: React.ChangeEvent<HTMLInputElement>) => change(event.target.checked)} : {defaultChecked: value})}/>
    <span>Signature required on delivery</span>
  </label>;
}
