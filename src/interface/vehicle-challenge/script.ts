import type { TurnstileApi } from './types';
let loading: Promise<TurnstileApi> | undefined;

function insertScript(): Promise<TurnstileApi> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const timer = setTimeout(() => finish(), 15000);
    function finish(api?: TurnstileApi) {
      clearTimeout(timer); script.onload = null; script.onerror = null;
      if (api) resolve(api);
      else { script.remove(); reject(new Error('Vehicle verification could not be loaded. Please retry.')); }
    }
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true; script.defer = true;
    script.onload = () => finish(window.turnstile);
    script.onerror = () => finish();
    document.head.append(script);
  });
}
export function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!loading) loading = insertScript().catch(error => { loading = undefined; throw error; });
  return loading;
}
