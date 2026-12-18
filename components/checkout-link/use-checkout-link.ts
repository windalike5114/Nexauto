'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { checkoutLinkNeedsConfirmation, type CheckoutLinkSelection } from '@/src/domain/checkout-link';
import { persistVehicleContextCookie } from '@/src/interface/vehicle-context';
import { useCart } from '../cart';
import { useVehicleContext } from '../vehicle-context';

export function useCheckoutLink(selection: CheckoutLinkSelection) {
  const { lines, drawer } = useCart();
  const { replace } = lines, { close } = drawer;
  const { selectVehicle, ready: vehicleReady } = useVehicleContext();
  const started = useRef(false);
  const [error, setError] = useState('');
  const conflict = checkoutLinkNeedsConfirmation(lines.items, selection);
  const start = useCallback(() => {
    if (started.current) return;
    if (!persistVehicleContextCookie(selection.vehicle)) {
      setError('Your vehicle could not be saved. Please allow site cookies and try again.'); return;
    }
    started.current = true;
    replace(selection.items);
    close();
    selectVehicle(selection.vehicle, '/checkout');
  }, [selection, replace, close, selectVehicle]);
  useEffect(() => {
    if (lines.ready && vehicleReady && !conflict && !error) start();
  }, [lines.ready, vehicleReady, conflict, error, start]);
  return { start, error, confirm: lines.ready && vehicleReady && conflict && !started.current };
}
