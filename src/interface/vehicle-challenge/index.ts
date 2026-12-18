import { vehicleProofBinding } from '../../domain/vehicle-security';
import type { TurnstileApi } from './types';
import { loadTurnstile } from './script';

function challenge(api: TurnstileApi, sitekey: string, binding: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const container = document.createElement('div');
    container.setAttribute('aria-label', 'Vehicle security verification');
    Object.assign(container.style, { position: 'fixed', bottom: '16px', left: '50%', transform: 'translateX(-50%)', zIndex: '100', maxWidth: 'calc(100vw - 24px)', width: '300px' });
    document.body.append(container);
    let widgetId: string | undefined, settled = false;
    const timer = setTimeout(() => finish(), 90000);
    function finish(token?: string) {
      if (settled) return;
      settled = true; clearTimeout(timer);
      try { if (widgetId) api.remove(widgetId); } catch { /* SDK teardown must not strand a completed lookup. */ }
      container.remove();
      if (token) resolve(token); else reject(new Error('Vehicle verification failed. Please retry.'));
    }
    try {
      widgetId = api.render(container, { sitekey, action: 'vehicle_applications', cData: binding,
        appearance: 'interaction-only', size: 'flexible', 'response-field': false, retry: 'never',
        callback: token => queueMicrotask(() => finish(token)), 'error-callback': () => finish(),
        'expired-callback': () => finish(), 'timeout-callback': () => finish() });
      if (!widgetId) finish();
    } catch { finish(); }
  });
}
export async function requestVehicleProof(url: string): Promise<string> {
  const sitekey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  if (!sitekey || typeof window === 'undefined') throw new Error('Vehicle verification is unavailable. Please retry.');
  const params = new URL(url, window.location.origin).searchParams;
  const binding = vehicleProofBinding(params.get('makeId') ?? '', params.get('modelId') ?? '', params.get('year') ?? '');
  return challenge(await loadTurnstile(), sitekey, binding);
}
