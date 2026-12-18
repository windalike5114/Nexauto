import type Stripe from 'stripe';
import { z } from 'zod';
import type { FollowupCandidate, FollowupCheckout } from '@/src/domain/checkout-followup';

const httpsUrl = z.url().refine(value => {
  const url = new URL(value);
  return url.protocol === 'https:' && !url.username && !url.password;
});
const amount = z.number().int().nonnegative();
const checkoutSchema = z.object({
  checkoutUrl: httpsUrl,
  pricingVersion: z.string().optional(),
  expiresAt: z.number().int().positive(),
  currency: z.literal('nzd'),
  totalMinor: amount,
  items: z.array(z.object({
    name: z.string().trim().min(1), quantity: z.number().int().positive(),
    lineTotalMinor: amount, imageUrl: httpsUrl.nullable(),
  })).min(1).max(100),
});

function isUnpaid(session: Stripe.Checkout.Session, candidate: FollowupCandidate) {
  return session.livemode && session.status === 'open' && session.payment_status === 'unpaid'
    && session.mode === 'payment' && session.payment_intent === null && session.metadata?.order_id === candidate.orderId;
}

export async function isLiveUnpaidCheckout(stripe: Stripe, candidate: FollowupCandidate) {
  return isUnpaid(await stripe.checkout.sessions.retrieve(candidate.sessionId), candidate);
}

export async function readFollowupCheckout(stripe: Stripe, candidate: FollowupCandidate): Promise<FollowupCheckout | null> {
  const session = await stripe.checkout.sessions.retrieve(candidate.sessionId);
  if (!isUnpaid(session, candidate) || !session.url) return null;
  const lines = await stripe.checkout.sessions.listLineItems(candidate.sessionId, { limit: 100, expand: ['data.price.product'] });
  if (lines.has_more) throw new Error('Checkout reminder items are incomplete');
  return checkoutSchema.parse({
    checkoutUrl: session.url,
    ...(session.metadata?.pricing_version?{pricingVersion:session.metadata.pricing_version}:{}),
    expiresAt: session.expires_at * 1000,
    currency: session.currency,
    totalMinor: session.amount_total,
    items: lines.data.map(line => ({
      name: line.description, quantity: line.quantity, lineTotalMinor: line.amount_total, imageUrl: productImage(line.price),
    })),
  });
}

function productImage(price: Stripe.Price | null) {
  const product = price?.product;
  if (!product || typeof product === 'string' || product.deleted) return null;
  const image = httpsUrl.safeParse(product.images[0]);
  return image.success ? image.data : null;
}
