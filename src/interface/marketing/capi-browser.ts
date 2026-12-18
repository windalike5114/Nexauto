import type {AdvertisingBasis, MarketingEvent} from '../../domain/marketing';
import {advertisingAllowed, advertisingBasis, advertisingOptedOut} from './consent';
import {makeCapiBrowserDispatcher} from './capi-dispatch';

export function syncAdvertisingConsent(allow: boolean, basis: AdvertisingBasis = 'explicit') {
  if (typeof document === 'undefined') return;
  allow = allow && !advertisingOptedOut();
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  const choice = allow ? basis === 'nz_default' ? 'default' : 'granted' : 'denied';
  document.cookie = `nexauto-ad-consent=${choice}; Path=/; SameSite=Lax; Max-Age=15552000${secure}`;
  if (!allow) return;
  const click = new URL(location.href).searchParams.get('fbclid');
  const existing = document.cookie.split(';').find(value => value.trim().startsWith('_fbc='));
  if (click && /^[A-Za-z0-9_-]{1,500}$/.test(click) && !existing?.endsWith(`.${click}`)) {
    document.cookie = `_fbc=fb.1.${Date.now()}.${click}; Path=/; SameSite=Lax; Max-Age=7776000${secure}`;
  }
}

function postCapiBrowserEvent(event: MarketingEvent, path: string) {
  void fetch('/api/marketing/events', {
    method: 'POST', headers: {'Content-Type': 'application/json'}, keepalive: true,
    body: JSON.stringify({event, path}),
  }).catch(() => {});
}

const dispatch = makeCapiBrowserDispatcher({
  allowed: advertisingAllowed, cookie: () => document.cookie, now: () => performance.now(),
  delay: (callback, milliseconds) => {window.setTimeout(callback, milliseconds);},
  onPageHide: callback => {
    window.addEventListener('pagehide', callback);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') callback();
    });
  },
  send: postCapiBrowserEvent,
});

export function sendCapiBrowserEvent(event: MarketingEvent) {
  if (typeof location === 'undefined' || typeof document === 'undefined') return;
  if (!['AddToCart','InitiateCheckout','ViewContent','FitmentMatched','PageView'].includes(event.name)) return;
  try {
    if (!advertisingAllowed()) return;
    syncAdvertisingConsent(true, advertisingBasis() ?? 'explicit');
    const path = event.name === 'PageView' ? event.page_path : location.pathname;
    if (path) dispatch(event, path);
  } catch { /* Measurement is optional for shopping. */ }
}
