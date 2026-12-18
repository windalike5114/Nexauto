import {christmas, christmasBulbPercent, isChristmasBulb, isChristmasFrontPair} from './christmas';
export {christmas, christmasCoreBulbSkus, christmasBulbPercent, isChristmasBulb, isChristmasFrontPair} from './christmas';
export type {ChristmasBulbProduct} from './christmas';

// Historical dates remain available for frozen orders and regression fixtures.
// Black Friday ended on 29 November and has no future activation window.
export const blackFriday = {
  id: 'black-friday-2026', start: Date.parse('2026-11-08T11:00:00Z'),
  phaseEnd: Date.parse('2026-11-27T11:00:00Z'), end: Date.parse('2026-11-29T11:00:00Z'),
  label: 'Black Friday', earlyLabel: 'Black Friday Early Bird',
};
export type CampaignPrice = {price:number;compareAtPrice?:number|null;regularPrice?:number;discountPercent?:number};
export type CampaignProduct = CampaignPrice & {category?:string;sku?:string;frontPair?:boolean};
export type CampaignIdentity = Pick<CampaignProduct,'category'|'sku'|'frontPair'> & Partial<CampaignPrice>;
export function campaignState(now = Date.now()) {
  if (now >= christmas.start && now < christmas.end) {
    return {active: true, phase: 'christmas', id: christmas.id, label: christmas.label, dates: christmas.dates};
  }
  const active = now >= blackFriday.start && now < blackFriday.end;
  return {active, phase: active ? now < blackFriday.phaseEnd ? 'early-bird' : 'final-weekend' : 'inactive',
    id: active ? blackFriday.id : null,
    label: active && now < blackFriday.phaseEnd ? blackFriday.earlyLabel : blackFriday.label,
    dates: now < blackFriday.phaseEnd ? '9–27 November 2026' : '28–29 November 2026'};
}
export function campaignPercent(product: CampaignIdentity, now = Date.now()) {
  if (campaignState(now).id === christmas.id) {
    if (isChristmasFrontPair(product)) return Math.round((1 - christmas.frontPairMinor / (wiperReferencePrice(product.sku ?? '') * 100)) * 100);
    return christmasBulbPercent(product);
  }
  if(product.frontPair || /^WPFP\d+$/.test(product.sku ?? '')) return 40;
  if(/^WPR\d+$/.test(product.sku ?? '')) return 10;
  if(/^NOF\d+$/.test(product.sku??'')||['filter','filters','oil-filter'].includes(product.category ?? '')) return 15;
  if(/^NBP\d+$/.test(product.sku??'')||['brake-pad','brakes'].includes(product.category ?? '')) return 10;
  return 0;
}
export function campaignPrice(product: CampaignProduct, now = Date.now()):CampaignPrice {
  const regularPrice = product.regularPrice ?? product.price;
  const state = campaignState(now);
  if (state.id === christmas.id) return christmasPrice(product, regularPrice);
  const percent = state.active ? campaignPercent(product, now) : 0;
  if(!percent) return {price:regularPrice,compareAtPrice:product.compareAtPrice};
  const reference = product.compareAtPrice ?? (percent===40?wiperReferencePrice(product.sku??''):regularPrice);
  if(!Number.isFinite(reference) || reference <= 0) return {price:regularPrice,compareAtPrice:product.compareAtPrice};
  return {price: Math.round(Math.round(reference * 100) * (100 - percent) / 100) / 100,
    compareAtPrice:reference,regularPrice,discountPercent:percent};
}
function christmasPrice(product: CampaignProduct, regularPrice: number): CampaignPrice {
  const pair = isChristmasFrontPair(product);
  if (!pair && !isChristmasBulb({...product,regularPrice})) return {price: regularPrice, compareAtPrice: product.compareAtPrice};
  const price = pair ? Math.min(regularPrice, christmas.frontPairMinor / 100)
    : Math.round(Math.round(regularPrice * 100) * (100 - christmasBulbPercent({...product,regularPrice})) / 100) / 100;
  return {price, regularPrice, compareAtPrice: pair ? wiperReferencePrice(product.sku ?? '') : regularPrice,
    discountPercent: pair ? undefined : christmasBulbPercent({...product,regularPrice})};
}
export function welcomeRegistrationAllowed(registeredAt?:string) {
  if(registeredAt === undefined) return true;
  const registered = Date.parse(registeredAt);
  return Number.isFinite(registered) && [blackFriday,christmas].every(event=>registered<event.start||registered>=event.end);
}
export function welcomeCouponEnabled(now = Date.now()) {
  return campaignState(now).id !== christmas.id;
}
import {wiperReferencePrice} from '../storefront';
