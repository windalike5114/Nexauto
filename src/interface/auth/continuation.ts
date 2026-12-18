import {z} from 'zod';

export const authContinuationSchema=z.enum(['/account','/checkout']);
export type AuthContinuation=z.infer<typeof authContinuationSchema>;
export function authContinuationPath(value:unknown):AuthContinuation {
  const parsed=authContinuationSchema.safeParse(value);
  return parsed.success?parsed.data:'/account';
}
export function accountContinuationHref(pathname:string) {
  return ['/cart','/checkout','/checkout/cancel'].includes(pathname)?'/account?next=%2Fcheckout':'/account';
}
