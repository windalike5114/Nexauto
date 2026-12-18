'use client';
import { useEffect, useRef, type FormEvent } from 'react';
import type { CheckoutShippingAddress } from '@/lib/domain/checkout';
import { MAX_DELIVERY_NOTES_LENGTH } from '@/src/domain/checkout';

type FieldName = 'recipientName' | 'phone' | 'line1' | 'line2' | 'suburb' | 'city' | 'region' | 'postcode';
type Field = { name: FieldName; label: string; autoComplete: string; maxLength: number; required?: boolean; pattern?: string; type?: string };
const fields: Field[] = [
  { name: 'recipientName', label: 'Recipient name', autoComplete: 'shipping name', maxLength: 120, required: true },
  { name: 'phone', label: 'Phone number', autoComplete: 'shipping tel', maxLength: 40, required: true, type: 'tel' },
  { name: 'line1', label: 'Street address', autoComplete: 'shipping address-line1', maxLength: 160, required: true },
  { name: 'line2', label: 'Apartment, unit, etc. (optional)', autoComplete: 'shipping address-line2', maxLength: 160 },
  { name: 'suburb', label: 'Suburb (optional)', autoComplete: 'shipping address-level3', maxLength: 80 },
  { name: 'city', label: 'City', autoComplete: 'shipping address-level2', maxLength: 80, required: true },
  { name: 'region', label: 'Region (optional)', autoComplete: 'shipping address-level1', maxLength: 80 },
  { name: 'postcode', label: 'Postcode', autoComplete: 'shipping postal-code', maxLength: 4, pattern: '[0-9]{4}', required: true },
];
type Props = { address: CheckoutShippingAddress; pending: boolean; error: string;
  save(event: FormEvent<HTMLFormElement>): void; cancel(): void };

export function SavedDeliveryEditor({ address, pending, error, save, cancel }: Props) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { form.current?.querySelector('input')?.focus(); }, []);
  return <form ref={form} onSubmit={save} className="mt-5">
    <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
      {fields.map(field => <label key={field.name} className={`block text-sm font-semibold ${field.name === 'line1' || field.name === 'line2' ? 'sm:col-span-2' : ''}`}>
        {field.label}<input name={field.name} defaultValue={address[field.name] ?? ''} autoComplete={field.autoComplete}
          required={field.required} maxLength={field.maxLength} pattern={field.pattern} type={field.type ?? 'text'}
          className="mt-2 h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 font-normal outline-none focus:border-ink focus:ring-2 focus:ring-ink/10" />
      </label>)}
      <p className="text-sm text-steel sm:col-span-2">New Zealand</p>
      <label className="block text-sm font-semibold sm:col-span-2">Delivery notes (optional)
        <textarea name="deliveryNotes" defaultValue={address.deliveryNotes ?? ''} rows={3} maxLength={MAX_DELIVERY_NOTES_LENGTH}
          className="mt-2 w-full rounded-lg border border-zinc-300 p-3 font-normal outline-none focus:border-ink focus:ring-2 focus:ring-ink/10" />
      </label>
    </fieldset>
    {error ? <p role="alert" className="mt-4 text-sm text-signal">{error}</p> : null}
    <div className="mt-5 flex justify-end gap-3">
      <button type="button" disabled={pending} onClick={cancel} className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-semibold disabled:opacity-50">Cancel</button>
      <button disabled={pending} className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{pending ? 'Saving…' : 'Save changes'}</button>
    </div>
  </form>;
}
