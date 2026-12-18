import {christmas, christmasBulbPercent, isChristmasFrontPair} from '@/src/domain/campaign';
import {wiperReferencePrice} from '@/src/domain/storefront';
import type {PricingInputItem} from './input';

export function christmasLineAmounts(item: PricingInputItem, hasFrontPair: boolean) {
  const regular = item.regularUnitAmountMinor ?? item.unitAmountMinor;
  const pair = isChristmasFrontPair(item);
  const reference = pair ? Math.round(wiperReferencePrice(item.sku) * 100) : regular;
  const percent = christmasBulbPercent({sku:item.sku,category:item.category,price:regular / 100},hasFrontPair);
  const unit = pair ? Math.min(regular, christmas.frontPairMinor)
    : Math.round(regular * (100 - percent) / 100);
  return {reference, discount: (reference - unit) * item.quantity};
}
