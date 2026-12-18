import 'server-only';
import Stripe from 'stripe';
import { makeReadSavedCheckout, makeSaveSavedDelivery } from '@/src/application/saved-checkout';
import { createSavedCheckoutLink, makeSavedCheckoutRepository, makeSavedDeliveryRepository, savedCheckoutTokenHash } from '../../saved-checkout';
import { readFollowupCheckout } from '../../checkout-followup';
import type { FollowupCandidate } from '@/src/domain/checkout-followup';
import { CheckoutShippingAddressSchema } from '@/src/interface/commerce-validation';
import { makeSavedCheckoutEntry, makeSavedCheckoutPay, makeSavedDeliveryPost } from '@/src/interface/saved-checkout';
import { serviceDatabase } from '../database';
import { getSiteUrl } from '../mail-config';

function paymentClient() {
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret || !/^(sk|rk)_live_/.test(secret)) throw new Error('Saved checkout unavailable');
  return new Stripe(secret, { timeout: 7000, maxNetworkRetries: 0 });
}

export const readSavedCheckout = makeReadSavedCheckout({
  repository: makeSavedCheckoutRepository(serviceDatabase, value => CheckoutShippingAddressSchema.parse(value)),
  tokenHash: savedCheckoutTokenHash, now: Date.now,
  readCheckout: candidate => readFollowupCheckout(paymentClient(), candidate),
});
export const savedCheckoutEntryGET = makeSavedCheckoutEntry(process.env.NODE_ENV === 'production');
export const savedCheckoutPayPOST = makeSavedCheckoutPay(readSavedCheckout);
export const savedDeliveryPOST = makeSavedDeliveryPost(makeSaveSavedDelivery({
  read: readSavedCheckout, repository: makeSavedDeliveryRepository(serviceDatabase), tokenHash: savedCheckoutTokenHash,
}));
export const createFollowupReturnLink = (candidate: FollowupCandidate, expiresAt: number) =>
  createSavedCheckoutLink(serviceDatabase(), getSiteUrl(), candidate, expiresAt);
