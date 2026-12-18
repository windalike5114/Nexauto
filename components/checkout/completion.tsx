'use client';
import { useEffect,useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { makeCheckoutCompletion } from '@/src/interface/checkout';
import { useCart } from '../cart';
import { AuthenticationForm } from '../auth/form';
import { useAuthForm } from '../auth/use-auth-form';

export type CheckoutCompletionProps = { paymentConfirmed: boolean;customerEmail: string;customerName: string;signedIn: boolean };
export function CheckoutCompletion({paymentConfirmed,customerEmail,customerName,signedIn}: CheckoutCompletionProps) {
  const {lines:{clear:clearCart}} = useCart();
  const complete = useRef<ReturnType<typeof makeCheckoutCompletion> | null>(null);
  if (!complete.current) complete.current = makeCheckoutCompletion({clearCart,
    persistEmptyCart: () => window.localStorage.setItem('nexauto-cart','[]'),
    emitComplete: () => window.dispatchEvent(new Event('nexauto:checkout-complete')),
  });
  useEffect(() => { complete.current?.(paymentConfirmed); },[paymentConfirmed]);
  if (!paymentConfirmed) return null;
  return <div className="mt-6 space-y-4 text-left">
      <div className="flex flex-wrap gap-2">
        <Link href="/account" className="inline-flex h-10 items-center rounded bg-ink px-4 text-sm font-black text-white">View account</Link>
        <Link href="/" className="inline-flex h-10 items-center rounded border border-black/10 bg-white px-4 text-sm font-black text-ink">Wiper finder</Link>
      </div>
    {!signedIn ? <CheckoutRegistration email={customerEmail} name={customerName}/> : null}
  </div>;
}

function CheckoutRegistration({email,name}: {email: string;name: string}) {
  const router = useRouter();
  const form = useAuthForm('sign-up',async () => { router.push('/account'); router.refresh(); },{email,name});
  return <AuthenticationForm state={form} registrationOnly/>;
}
