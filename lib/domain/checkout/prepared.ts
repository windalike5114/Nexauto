import type {CartItem} from '@/src/domain/storefront';
import type {CalculatedOrderPricing,CouponBenefit} from '@/lib/domain/pricing';
import {fromMinorUnits} from '@/lib/domain/shared';
import type {CreateCheckoutCommand} from './command';
import type {TrustedCheckoutItem,PendingCheckoutOrderInput,StripeCheckoutSessionAdapterInput} from './session';
import {CHECKOUT_CONTRACT_VERSION,PRICING_VERSION} from './contracts';
import {buildRewardState} from './reward-state';
import {normalizeVehicleContext,toLegacyVehicleSnapshot} from './vehicle-context';
import type {VerifiedCheckoutSelection} from './selection';
import {campaignState} from '@/src/domain/campaign';

export type PreparedCheckout={pendingOrderInput:PendingCheckoutOrderInput;paymentInput:Omit<StripeCheckoutSessionAdapterInput,'orderId'|'orderNumber'>};
export function buildVehicleMetadata(items:TrustedCheckoutItem[]){
  const attributes=items.map(item=>item.attributes).find(entry=>entry.vehicle_application_id||entry.vehicle_fitment_application_id||entry.vehicle_make||entry.vehicle_model||entry.vehicle_year||entry.vehicle);
  return toLegacyVehicleSnapshot(normalizeVehicleContext(attributes));
}
function checkoutItems(items:CartItem[],pricing:CalculatedOrderPricing,selections:ReadonlyMap<number,VerifiedCheckoutSelection>):TrustedCheckoutItem[]{
  return items.map((item,index)=>{
    const line=pricing.lines[index];
    if(!line)throw new Error('Checkout pricing line missing.');
    return {cartItem:item,id:item.variantId,productId:item.productId,sku:item.sku,name:item.name,price:fromMinorUnits(line.unitAmountMinor),checkoutQuantity:1,
      vehicleSnapshot:selections.get(index)?.vehicleSnapshot??null,
      wiperSnapshot:selections.get(index)?.wiperSnapshot??null,
      checkoutLineTotal:fromMinorUnits(line.totalMinor),bundleDiscount:fromMinorUnits(line.bundleDiscountMinor),
      ...(typeof line.metadata.campaignDiscountMinor==='number'?{campaignDiscount:fromMinorUnits(line.metadata.campaignDiscountMinor)}:{}),attributes:{...item.attributes,
        ...(typeof line.metadata.campaignDiscountMinor==='number'?{campaign_discount:fromMinorUnits(line.metadata.campaignDiscountMinor)}:{}),
        ...(line.welcomeRewardMinor>0?{welcome_reward_discount:fromMinorUnits(line.welcomeRewardMinor)}:{}),
        ...(line.couponDiscountMinor>0?{coupon_discount:fromMinorUnits(line.couponDiscountMinor)}:{})}};
  });
}
function persistencePricing(pricing:CalculatedOrderPricing['result'],couponCode:string|null):PendingCheckoutOrderInput['pricing']{
  const subtotal=fromMinorUnits(pricing.productSubtotalMinor),reward=fromMinorUnits(pricing.welcomeRewardMinor);
  const shipping=fromMinorUnits(pricing.shippingMinor),gst=fromMinorUnits(pricing.gstIncludedMinor),total=fromMinorUnits(pricing.grandTotalMinor);
  return {checkoutVersion:CHECKOUT_CONTRACT_VERSION,pricingVersion:PRICING_VERSION,productsSubtotal:subtotal,merchandiseSubtotal:subtotal,
    ...(pricing.discounts.some(discount=>discount.metadata.campaignId)?{campaignId:campaignState().id??undefined}:{}),
    bundleDiscount:fromMinorUnits(pricing.bundleDiscountMinor),...(pricing.discounts.some(discount=>typeof discount.metadata.campaignId==='string')?{campaignDiscount:fromMinorUnits(pricing.discounts.filter(discount=>typeof discount.metadata.campaignId==='string').reduce((sum,discount)=>sum+discount.amountMinor,0))}:{}),welcomeRewardDiscount:reward,rewardDiscount:reward,
    couponDiscount:fromMinorUnits(pricing.couponDiscountMinor),shipping,shippingAmount:shipping,gstIncluded:gst,taxAmount:gst,finalSubtotal:total,total,couponCode};
}
function paymentItems(items:TrustedCheckoutItem[]):TrustedCheckoutItem[]{
  return items.map(({vehicleSnapshot,wiperSnapshot,...item})=>item);
}
export function buildPreparedCheckout(command:CreateCheckoutCommand,trusted:CartItem[],calculated:CalculatedOrderPricing,coupon:CouponBenefit|undefined,eligible:boolean,selections:ReadonlyMap<number,VerifiedCheckoutSelection>):PreparedCheckout {
  const items=checkoutItems(trusted,calculated,selections),vehicle=buildVehicleMetadata(items),pricing=calculated.result;
  const couponCode=coupon?.code??command.couponCode??null;
  const rewardState=buildRewardState({requested:command.welcomeRewardApplied,hasCustomerEmail:Boolean(command.customer.userId&&command.customer.email),eligible,
    appliedAmountMinor:pricing.welcomeRewardMinor,subtotalAfterBundleMinor:pricing.productSubtotalMinor-pricing.bundleDiscountMinor});
  return {pendingOrderInput:{checkoutRequestId:command.checkoutRequestId,items,customerEmail:command.customer.email,shippingAddress:command.shippingAddress,billingAddress:command.billingAddress,
    vehicle,currency:'nzd',pricing:persistencePricing(pricing,couponCode),rewardState},
    paymentInput:{checkoutRequestId:command.checkoutRequestId,siteUrl:command.siteUrl,customerEmail:command.customer.email,pricingVersion:PRICING_VERSION,discountPresentation:'separate',
      shippingAddress:command.shippingAddress,billingAddress:command.billingAddress,items:paymentItems(items),vehicle,pricing,couponCode}};
}
