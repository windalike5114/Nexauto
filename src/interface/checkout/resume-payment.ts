import {z} from 'zod';
import {CheckoutShippingAddressSchema} from '../commerce-validation';
import {differentCheckoutAddresses,type CheckoutResumeDetails} from '../../domain/checkout';

const payment = z.object({customerEmail:z.email(),shippingAddress:CheckoutShippingAddressSchema,
  billingAddress:CheckoutShippingAddressSchema.optional(),hasDifferentShippingAddress:z.boolean().optional()});
export function decodeCheckoutResumePayment(json:string):CheckoutResumeDetails {
  const draft=payment.parse(JSON.parse(json));
  const billingAddress=draft.billingAddress??draft.shippingAddress;
  return {email:draft.customerEmail,billingAddress,shippingAddress:draft.shippingAddress,
    hasDifferentShippingAddress:draft.hasDifferentShippingAddress??differentCheckoutAddresses(billingAddress,draft.shippingAddress),
    deliveryNotes:draft.shippingAddress.deliveryNotes??''};
}
