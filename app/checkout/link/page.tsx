import type { Metadata } from 'next';
import { CheckoutLink, CheckoutLinkUnavailable } from '@/components/checkout-link';
import { prepareCheckoutLink } from '@/src/infrastructure/di/checkout-link';
import { parseCheckoutLink, checkoutLinkErrorMessage } from '@/src/interface/checkout-link';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Your checkout', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function CheckoutLinkPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const request = parseCheckoutLink(await searchParams);
  if (!request) return <CheckoutLinkUnavailable message="This checkout link is invalid. Please contact us for a new link." />;
  const result = await prepareCheckoutLink(request);
  return result.ok ? <CheckoutLink selection={result.value} /> : <CheckoutLinkUnavailable message={checkoutLinkErrorMessage(result.error)} />;
}
