import type {Result} from '../result';

export function checkoutReturnOrigin(requestUrl: string, configuredUrl: string, production: boolean): Result<string,'CHECKOUT_ORIGIN_INVALID'> {
  try {
    const url = new URL(requestUrl);
    if (url.username || url.password) return {ok:false,error:'CHECKOUT_ORIGIN_INVALID'};
    if (url.protocol === 'https:' && ['https://nexautoparts.co.nz','https://www.nexautoparts.co.nz'].includes(url.origin))
      return {ok:true,value:url.origin};
    const configured = new URL(configuredUrl);
    if (!production && ['localhost','127.0.0.1','[::1]'].includes(url.hostname) &&
        ['http:','https:'].includes(url.protocol) && url.origin === configured.origin)
      return {ok:true,value:url.origin};
  } catch { /* Invalid configuration or request origins must not become payment return URLs. */ }
  return {ok:false,error:'CHECKOUT_ORIGIN_INVALID'};
}
