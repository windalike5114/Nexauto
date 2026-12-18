'use client';
import {useEffect, useRef, useState} from 'react';
import type {CheckoutProgress, CheckoutProgressDelivery} from '@/src/domain/checkout-progress';
import {progressInput, requestCheckoutProgress, toProgressItem} from '@/src/interface/checkout-progress';
import type {CartModel} from '../cart';
import type {DeliveryModel} from './use-delivery';

export function useCheckoutProgress(cart: CartModel, delivery: DeliveryModel) {
  const state = useProgressState(cart.reward.userId, delivery);
  const persistence = useSaveProgress(cart, delivery, state);
  return {...state, ...persistence};
}

function useProgressState(userId: string, delivery: DeliveryModel) {
  const [progress, setProgress] = useState<CheckoutProgress | null>(null);
  const [step, setStep] = useState(1), [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const generation = useRef(0);
  const {ready, restore, hasSavedPayment, setEmail} = delivery;
  useEffect(() => {
    let active = true;
    const tracker = generation;
    tracker.current++;
    setLoading(true); setProgress(null); setStep(1); setError('');
    if (!ready) return () => {active = false;};
    void requestCheckoutProgress().then(result => {
      if (!active) return;
      setLoading(false);
      if (!result.ok) {setError(result.error.message); return;}
      setProgress(result.value);
      if (!hasSavedPayment) restoreProgress(result.value, restore, setEmail);
      setStep(hasSavedPayment || result.value?.delivery ? 3 : result.value ? 2 : 1);
    });
    return () => {active = false; tracker.current++;};
  }, [ready, restore, hasSavedPayment, userId, reload, setEmail]);
  return {progress, setProgress, step, setStep, loading, error, setError, generation,
    retry: () => setReload(value => value + 1)};
}

function useSaveProgress(cart: CartModel, delivery: DeliveryModel, state: ReturnType<typeof useProgressState>) {
  const [saving, setSaving] = useState(false), pending = useRef(false);
  const {progress, setProgress, loading, generation, setError} = state;
  useEffect(() => {pending.current = false; setSaving(false);}, [cart.reward.userId, delivery.ready]);
  async function save(details: CheckoutProgressDelivery | null) {
    if (pending.current || loading) return null;
    setError('');
    const input = progressInput.safeParse({email: delivery.email, revision: progress?.revision ?? 0,
      items: cart.lines.items.map(toProgressItem), delivery: details});
    if (!input.success) {
      const field = input.error.issues[0]?.path[0];
      if (field === 'email') setError('Please enter a valid email address.');
      else if (field === 'items') setError('Please review the items in your cart before continuing.');
      else if (field === 'delivery') setError('Please check your phone number and address, including the four-digit postcode.');
      else setError('Unable to save checkout progress. Please reload your saved details.');
      return null;
    }
    const current = generation.current;
    pending.current = true; setSaving(true);
    const result = await requestCheckoutProgress(input.data);
    if (current !== generation.current) return null;
    pending.current = false; setSaving(false);
    if (!result.ok) {setError(result.error.message); return null;}
    setProgress(result.value);
    return result.value;
  }
  return {saving, save};
}

function restoreProgress(progress: CheckoutProgress | null, restore: DeliveryModel['restore'], setEmail: DeliveryModel['setEmail']) {
  if (!progress) return;
  setEmail(progress.email);
  if (!progress.delivery) return;
  restore({email: progress.email, ...progress.delivery,
    deliveryNotes: progress.delivery.shippingAddress.deliveryNotes ?? ''});
}

export function deliveryProgress(delivery: DeliveryModel): CheckoutProgressDelivery {
  return {billingAddress: delivery.billingAddress, shippingAddress: delivery.address,
    hasDifferentShippingAddress: delivery.hasDifferentBillingAddress};
}
export type ProgressModel = ReturnType<typeof useCheckoutProgress>;
