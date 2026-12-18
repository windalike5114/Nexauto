'use client';
import {useCallback, useEffect, useRef, useState} from 'react';
import {addressDetailsReply} from '@/src/interface/address-search';

export function useAddressDetails() {
  const active = useRef<AbortController | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const cancel = useCallback(() => {
    active.current?.abort();
    active.current = null;
    setLoading(false);
    setError(null);
  }, []);
  async function resolve(id: string) {
    cancel();
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    try {
      const response = await fetch(`/api/address/details?${new URLSearchParams({id})}`, {signal: controller.signal});
      if (!response.ok) throw new Error('Address unavailable');
      const result = addressDetailsReply.parse(await response.json());
      return controller.signal.aborted ? null : result.address;
    } catch {
      if (!controller.signal.aborted) setError('Unable to load this address. Try again or enter it manually.');
      return null;
    } finally {
      if (active.current === controller) {active.current = null; setLoading(false);}
    }
  }
  return {resolve, cancel, loading, error};
}
