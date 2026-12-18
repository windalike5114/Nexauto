import type {PricingInput} from './input';
import {PricingError} from './pricing.errors';

const amount=(value:number)=>Number.isSafeInteger(value)&&value>=0;
export function validatePricingInput(input:PricingInput):PricingInput {
  if(input.currency!=='nzd'||!input.items.length)throw new PricingError('Invalid pricing input.','INVALID_INPUT');
  for(const item of input.items){
    if(item.regularUnitAmountMinor!==undefined&&!amount(item.regularUnitAmountMinor))throw new PricingError('Invalid ordinary price.','INVALID_REGULAR_PRICE');
    if(item.referenceUnitAmountMinor!==undefined&&(!amount(item.referenceUnitAmountMinor)||!amount(item.referenceUnitAmountMinor*item.quantity)||item.referenceUnitAmountMinor<item.unitAmountMinor))throw new PricingError('Invalid reference price.','INVALID_REFERENCE_PRICE');
    if(!item.productId.trim()||!item.variantId.trim()||!item.sku.trim()||!item.name.trim()
      ||!Number.isInteger(item.quantity)||item.quantity<1||item.quantity>99||!amount(item.unitAmountMinor)
      ||!amount(item.quantity*item.unitAmountMinor))throw new PricingError('Invalid pricing line.','INVALID_LINE');
  }
  if(input.shipping.country!=='NZ'||!amount(input.shipping.standardShippingMinor))throw new PricingError('Invalid shipping.','INVALID_SHIPPING');
  if(input.shipping.address&&(input.shipping.address.country!=='NZ'||!/^\d{4}$/.test(input.shipping.address.postcode)))throw new PricingError('Invalid destination.','INVALID_SHIPPING');
  const coupon=input.coupon;
  if(coupon&&(!coupon.code.trim()||!coupon.label.trim()||(!coupon.percentOff&&!coupon.amountOffMinor)
    ||(coupon.percentOff!==undefined&&(!Number.isFinite(coupon.percentOff)||coupon.percentOff<=0||coupon.percentOff>100))
    ||(coupon.amountOffMinor!==undefined&&!amount(coupon.amountOffMinor))
    ||(coupon.stackWithChristmas!==undefined&&typeof coupon.stackWithChristmas!=='boolean')))throw new PricingError('Invalid coupon.','INVALID_COUPON');
  return input;
}
