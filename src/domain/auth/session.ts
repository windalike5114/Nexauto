export type AuthSession = {id:string;email:string|null;name:string|null;emailVerified:boolean};
export interface AuthSessionRepository { current():Promise<AuthSession|null>; }

export function sessionRefreshRequired(pathname: string) {
  const inGroup = (prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);
  // Public catalogue reads use their own quota guards and no account identity.
  if (pathname === '/' || pathname === '/specials' || ['/shop','/parts','/wipers','/oil-filters','/brake-pads','/bulbs','/products',
    '/api/vehicles','/api/catalogue','/api/fitment'].some(inGroup)) return false;
  return pathname !== '/api/site-analytics' && !['/api/marketing/', '/campaigns/', '/_next/'].some(prefix => pathname.startsWith(prefix));
}

export function authStorageChanged(key: string | null) {
  return key === 'nexauto:auth-changed';
}
