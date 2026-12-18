'use client';
import { useState, type FormEvent } from 'react';
import { requestSaveDelivery, type SavedCheckoutSummary } from '@/src/interface/saved-checkout';

export function useSavedCheckout(initial: SavedCheckoutSummary) {
  const [order, setOrder] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError('');
    const result = await requestSaveDelivery(order, form);
    if (result.ok) { setOrder(result.value); setEditing(false); setSaved(true); }
    else setError(result.error);
    setPending(false);
  }
  function edit() { setError(''); setSaved(false); setEditing(true); }
  function cancel() { setError(''); setEditing(false); }
  return { order, editing, pending, error, saved, save, edit, cancel };
}
export type SavedCheckoutModel = ReturnType<typeof useSavedCheckout>;
