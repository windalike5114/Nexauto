import {z} from 'zod';

const reference = z.object({key:z.string().regex(/^[a-zA-Z0-9_-]{1,120}$/),hash:z.string().regex(/^[a-f0-9]{64}$/).optional()});
function cookieName() { return window.location.protocol==='https:' ? '__Host-nexauto_checkout_resume' : 'nexauto_checkout_resume'; }

export function readResumeCookie() {
  try {
    const name=`${cookieName()}=`;
    const value=document.cookie.split(';').map(part=>part.trim()).find(part=>part.startsWith(name))?.slice(name.length);
    const parsed=reference.safeParse(JSON.parse(decodeURIComponent(value??'')));
    return parsed.success ? parsed.data : null;
  } catch { return null; }
}

export function writeResumeCookie(value: unknown) {
  try {
    const parsed=reference.safeParse(value);
    const encoded=parsed.success ? encodeURIComponent(JSON.stringify(parsed.data)) : '';
    const secure=window.location.protocol==='https:' ? '; Secure' : '';
    // The reference grants no access: the server still requires the checkout owner.
    document.cookie=`${cookieName()}=${encoded}; Path=/; Max-Age=${parsed.success?86400:0}; SameSite=Lax${secure}`;
  } catch { /* Checkout works without optional draft persistence. */ }
}
