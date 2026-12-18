import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { SavedCheckoutPanel, SavedCheckoutUnavailable } from '@/components/saved-checkout';
import { readSavedCheckout } from '@/src/infrastructure/di/saved-checkout';
import { emailAddresses } from '@/src/infrastructure/di/mail-config';
import { savedCheckoutSummary, savedCheckoutToken } from '@/src/interface/saved-checkout';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const metadata: Metadata = { title: 'Your saved checkout', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function SavedCheckoutPage() {
  const token = savedCheckoutToken((await cookies()).toString());
  if (!token) return <SavedCheckoutUnavailable support={emailAddresses.support} />;
  const result = await readSavedCheckout(token);
  if (!result.ok || !result.value) return <SavedCheckoutUnavailable support={emailAddresses.support} temporary={!result.ok} />;
  return <SavedCheckoutPanel order={savedCheckoutSummary(result.value)} />;
}
