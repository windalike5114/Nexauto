export function cataloguePagePolicy(pathname: string, hasSavedSelection: boolean) {
  const inGroup = (prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);
  const catalogue = ['/shop','/parts','/brake-pads','/oil-filters','/wipers','/bulbs','/products'].some(inGroup);
  const personalized = pathname === '/' || pathname === '/specials';
  return { catalogue, guarded: catalogue || (personalized && hasSavedSelection) };
}

export function signedCataloguePath(pathname: string) {
  return cataloguePagePolicy(pathname,false).catalogue || ['/api/vehicles/','/api/fitment/','/api/catalogue/'].some(prefix=>pathname.startsWith(prefix));
}

const callbackMethods: Record<string, readonly string[]> = {
  '/api/internal/ops/monitor':['GET'],
  '/api/internal/meta-capi':['GET'],
  '/api/internal/checkout-followup':['GET'],
  '/api/internal/inventory/expire':['GET'],
  '/api/internal/inventory/health':['GET'],
  '/api/internal/inventory/monitor':['GET'],
  '/auth/callback':['GET'],
  '/api/stripe/webhook':['POST'],
  '/api/webhooks/resend':['POST'],
  '/api/internal/recovery/webhooks':['GET','POST'],
  '/api/internal/recovery/emails':['POST'],
  '/api/internal/recovery/reconciliation':['POST'],
};
export function authenticatedCallback(pathname:string,method:string){return (callbackMethods[pathname] ?? []).includes(method);}
export function siteOriginPolicy(input: {hostname:string;pathname:string;method:string;production:boolean}) {
  if (!input.production || ['nexautoparts.co.nz','www.nexautoparts.co.nz'].includes(input.hostname)) return 'allow';
  if (authenticatedCallback(input.pathname,input.method)) return 'authenticated-callback';
  if (input.method==='GET' && (input.pathname.startsWith('/_next/static/') || input.pathname==='/_next/image' || input.pathname==='/favicon.ico')) return 'public-asset';
  return input.method==='GET' || input.method==='HEAD' ? 'canonical-redirect' : 'deny';
}
