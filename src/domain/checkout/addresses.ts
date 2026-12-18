import type {CheckoutShippingAddress} from '@/lib/domain/checkout';

export const MAX_DELIVERY_NOTES_LENGTH=500;

export function checkoutShippingAddress(
  billing:CheckoutShippingAddress,
  shipping:CheckoutShippingAddress,
  hasDifferentShippingAddress:boolean,
  notes:string,
):CheckoutShippingAddress {
  const address=hasDifferentShippingAddress?shipping:billing;
  return {...address,deliveryNotes:notes.trim()||undefined};
}
