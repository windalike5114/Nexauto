import { z } from 'zod';
import { privateJson } from '../http';
export const savedCheckoutCookie = 'nexauto_saved_checkout';
const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const savedCheckoutPrivateHeaders = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow' };

export function savedCheckoutToken(cookie: string | null) {
  const value = cookie?.split(';').map(field => field.trim()).find(field => field.startsWith(savedCheckoutCookie + '='))?.slice(savedCheckoutCookie.length + 1);
  const token = tokenSchema.safeParse(value);
  return token.success ? token.data : null;
}

export function makeSavedCheckoutEntry(secure: boolean) {
  return async (request: Request) => {
    const params = new URL(request.url).searchParams;
    const parsed = z.object({ token: tokenSchema }).strict().safeParse(Object.fromEntries(params));
    if (!parsed.success || params.size !== 1) return privateJson({ error: 'This saved checkout link is invalid.' }, 400);
    const cookie = `${savedCheckoutCookie}=${parsed.data.token}; Path=/checkout/saved; Max-Age=86400; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
    return new Response(null, { status: 303, headers: { ...savedCheckoutPrivateHeaders,
      Location: new URL('/checkout/saved', request.url).href, 'Set-Cookie': cookie } });
  };
}
