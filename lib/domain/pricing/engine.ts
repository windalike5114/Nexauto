import type { PricingDiscountLine, PricingLineItem, PricingResult } from './pricing.types';
import { pricingRules } from "./pricing.rules";
import { PricingError } from "./pricing.errors";
import { type PricingInput, type PricingInputItem } from './input';
import {validatePricingInput} from './input-rules';
import {welcomeCouponDiscountMinor} from './welcome-coupon';
import {campaignState,campaignPercent,blackFriday,christmas,isChristmasFrontPair,welcomeCouponEnabled} from '@/src/domain/campaign';
import {quoteShipping} from '@/src/domain/shipping';
import {christmasLineAmounts} from './christmas';
import {wiperReferencePrice} from '@/src/domain/storefront';

type PricingMode = 'ordinary' | 'legacy' | 'christmas';
export type PricedOrderLine = PricingLineItem & {
    name: string;
    bundleDiscountMinor: number;
    welcomeRewardMinor: number;
    couponDiscountMinor: number;
};
export type CalculatedOrderPricing = {
    result: PricingResult;
    lines: PricedOrderLine[];
};
export function computeOrderPricing(input: PricingInput): CalculatedOrderPricing {
    const pricingInput = validatePricingInput(input);
    if (campaignState().id !== christmas.id) return priceCandidate(pricingInput, campaignState().active ? 'legacy' : 'ordinary');
    const offer = priceCandidate(pricingInput, 'christmas');
    const ordinary = priceCandidate(pricingInput, 'ordinary');
    const best = ordinary.result.grandTotalMinor < offer.result.grandTotalMinor ? ordinary : offer;
    if (pricingInput.coupon?.stackWithChristmas !== true) return best;
    const automatic = priceCandidate({ ...pricingInput, coupon: undefined }, 'christmas');
    return automatic.result.grandTotalMinor < best.result.grandTotalMinor ? automatic : best;
}
function priceCandidate(pricingInput: PricingInput, mode: PricingMode): CalculatedOrderPricing {
    const hasFrontPair = pricingInput.items.some(item => isChristmasFrontPair(item));
    const baseLines = pricingInput.items.map(item => createBaseLine(item, mode, hasFrontPair));
    const campaignDiscountMinor = baseLines.reduce((sum,line)=>sum+line.discountMinor,0);
    const bundleDiscountMinor = mode === 'ordinary' ? calculateBundleDiscountMinor(pricingInput.items.map(item => ({...item, unitAmountMinor:item.regularUnitAmountMinor ?? item.unitAmountMinor}))) : 0;
    const linesAfterBundle = allocateDiscount(baseLines, bundleDiscountMinor, (line) => Boolean(line.metadata.bundleEligible), "bundleDiscountMinor");
    const subtotalAfterBundle = sumLineTotals(linesAfterBundle);
    const welcomeRewardMinor = welcomeCouponEnabled() && pricingInput.customer.welcomeRewardEligible && (mode==='ordinary'||campaignDiscountMinor===0)
        ? welcomeCouponDiscountMinor(subtotalAfterBundle)
        : 0;
    const linesAfterWelcome = allocateDiscount(linesAfterBundle, welcomeRewardMinor, () => true, "welcomeRewardMinor");
    const subtotalAfterWelcome = sumLineTotals(linesAfterWelcome);
    const applyCoupon = mode !== 'christmas' || campaignDiscountMinor === 0 || pricingInput.coupon?.stackWithChristmas === true;
    const couponDiscountMinor = applyCoupon ? calculateCouponDiscountMinor(pricingInput.coupon, subtotalAfterWelcome) : 0;
    const finalLines = allocateDiscount(linesAfterWelcome, couponDiscountMinor, () => true, "couponDiscountMinor");
    const discountLines = buildDiscountLines({
        bundleDiscountMinor,
        welcomeRewardMinor,
        couponDiscountMinor,
        couponLabel: pricingInput.coupon?.label,
        couponCode: pricingInput.coupon?.code
    });
    if(campaignDiscountMinor>0)discountLines.unshift({type:'manual',label:'Discount',amountMinor:campaignDiscountMinor,metadata:{campaignId:campaignState().id ?? blackFriday.id}});
    return orderPricingResult(pricingInput, finalLines, discountLines, {bundleDiscountMinor, welcomeRewardMinor, couponDiscountMinor});
}
function orderPricingResult(
    input: PricingInput,
    finalLines: PricedOrderLine[],
    discountLines: PricingDiscountLine[],
    amounts: Pick<PricingResult, 'bundleDiscountMinor' | 'welcomeRewardMinor' | 'couponDiscountMinor'>
): CalculatedOrderPricing {
    const productSubtotalMinor = finalLines.reduce((sum, line) => sum + line.subtotalMinor, 0);
    const merchandiseMinor = sumLineTotals(finalLines);
    const shippingMinor = input.shipping.address
        ? quoteShipping(merchandiseMinor, input.shipping.address).amountMinor ?? input.shipping.standardShippingMinor
        : input.shipping.promotionalFreeShipping ? pricingRules.shipping.promotionalFreeShippingMinor : input.shipping.standardShippingMinor;
    const discountTotalMinor = discountLines.reduce((sum, discount) => sum + discount.amountMinor, 0);
    const grandTotalMinor = Math.max(0, productSubtotalMinor - discountTotalMinor) + shippingMinor;
    const gstIncludedMinor = 0; // NexAutoParts is not registered for GST.
    const result:PricingResult = {
        currency: input.currency,
        lines: finalLines.map(({ name: _name, bundleDiscountMinor: _bundle, welcomeRewardMinor: _welcome, couponDiscountMinor: _coupon, ...line }) => line),
        productSubtotalMinor,
        discounts: discountLines,
        discountTotalMinor,
        ...amounts,
        shippingMinor,
        taxIncludedMinor: gstIncludedMinor,
        gstIncludedMinor,
        grandTotalMinor
    };
    return {
        result,
        lines: finalLines
    };
}
function createBaseLine(item: PricingInputItem, mode: PricingMode, hasFrontPair: boolean): PricedOrderLine {
    const amounts = mode === 'christmas' ? christmasLineAmounts(item, hasFrontPair) : null;
    const regular = item.regularUnitAmountMinor ?? item.unitAmountMinor;
    const ordinaryReference = mode==='ordinary' && campaignState().id===christmas.id && isChristmasFrontPair(item)
        ? Math.max(regular,Math.round(wiperReferencePrice(item.sku)*100)) : regular;
    const reference = amounts?.reference ?? (mode === 'legacy' && campaignPercent(item)>0
        ? item.referenceUnitAmountMinor ?? item.unitAmountMinor : ordinaryReference);
    const subtotalMinor = reference * item.quantity;
    const campaignDiscount = amounts?.discount ?? (reference - (mode === 'legacy' ? item.unitAmountMinor : regular)) * item.quantity;
    if (subtotalMinor < 0) {
        throw new PricingError("Line subtotal cannot be negative.", "NEGATIVE_LINE_SUBTOTAL");
    }
    return {
        lineId: item.lineId,
        productId: item.productId,
        variantId: item.variantId,
        sku: item.sku,
        name: item.name,
        quantity: item.quantity,
        unitAmountMinor: reference,
        subtotalMinor,
        discountMinor: campaignDiscount,
        totalMinor: subtotalMinor - campaignDiscount,
        bundleDiscountMinor: 0,
        welcomeRewardMinor: 0,
        couponDiscountMinor: 0,
        metadata: {
            ...(campaignDiscount>0?{campaignId:campaignState().id ?? blackFriday.id,campaignDiscountMinor:campaignDiscount}:{}),
            bundleEligible: item.bundleEligible,
            bundleCategory: item.bundleCategory,
            category: item.category,
            attributes: item.attributes
        }
    };
}
function calculateBundleDiscountMinor(items: PricingInputItem[]) {
    const eligibleUnits = items
        .filter((item) => item.bundleEligible && item.bundleCategory === pricingRules.frontWiperPairBundle.eligibleCategory)
        .flatMap((item) => Array.from({ length: item.quantity }, () => item.unitAmountMinor))
        .sort((a, b) => b - a);
    const eligibleSubtotal = eligibleUnits.reduce((sum, amount) => sum + amount, 0);
    let bundledTotal = 0;
    let index = 0;
    while (eligibleUnits.length - index >= 3) {
        bundledTotal += pricingRules.frontWiperPairBundle.threePairTotalMinor;
        index += 3;
    }
    if (eligibleUnits.length - index === 2) {
        bundledTotal += pricingRules.frontWiperPairBundle.twoPairTotalMinor;
        index += 2;
    }
    while (index < eligibleUnits.length) {
        const unitPrice = eligibleUnits[index];
        if (unitPrice === undefined)
            throw new Error('Wiper bundle price is missing');
        bundledTotal += unitPrice;
        index += 1;
    }
    return Math.max(0, eligibleSubtotal - bundledTotal);
}
function calculateCouponDiscountMinor(coupon: PricingInput["coupon"], amountMinor: number) {
    if (!coupon || amountMinor <= 0)
        return 0;
    if (coupon.percentOff) {
        return Math.min(amountMinor, Math.round((amountMinor * coupon.percentOff) / 100));
    }
    if (coupon.amountOffMinor) {
        return Math.min(amountMinor, coupon.amountOffMinor);
    }
    return 0;
}
function allocateDiscount(lines: PricedOrderLine[], discountMinor: number, isEligible: (line: PricedOrderLine) => boolean, field: "bundleDiscountMinor" | "welcomeRewardMinor" | "couponDiscountMinor") {
    if (discountMinor <= 0)
        return lines;
    const eligible = lines.map((line, index) => ({ line, index })).filter(({ line }) => isEligible(line) && line.totalMinor > 0);
    const eligibleSubtotal = eligible.reduce((sum, { line }) => sum + line.totalMinor, 0);
    if (eligibleSubtotal <= 0)
        return lines;
    let remainingDiscount = Math.min(discountMinor, eligibleSubtotal);
    const next = [...lines];
    eligible.forEach(({ line, index }, position) => {
        const isLast = position === eligible.length - 1;
        const lineDiscount = isLast ? remainingDiscount : Math.round((discountMinor * line.totalMinor) / eligibleSubtotal);
        const safeLineDiscount = Math.min(line.totalMinor, lineDiscount, remainingDiscount);
        remainingDiscount -= safeLineDiscount;
        next[index] = {
            ...line,
            [field]: line[field] + safeLineDiscount,
            discountMinor: line.discountMinor + safeLineDiscount,
            totalMinor: line.totalMinor - safeLineDiscount
        };
    });
    return next;
}
function buildDiscountLines({ bundleDiscountMinor, welcomeRewardMinor, couponDiscountMinor, couponLabel, couponCode }: {
    bundleDiscountMinor: number;
    welcomeRewardMinor: number;
    couponDiscountMinor: number;
    couponLabel?: string;
    couponCode?: string;
}): PricingDiscountLine[] {
    const discounts: PricingDiscountLine[] = [];
    if (bundleDiscountMinor > 0) {
        discounts.push({
            type: "bundle",
            label: bundleDiscountMinor >= 3000 ? pricingRules.frontWiperPairBundle.threePairLabel : pricingRules.frontWiperPairBundle.twoPairLabel,
            amountMinor: bundleDiscountMinor,
            metadata: {}
        });
    }
    if (welcomeRewardMinor > 0) {
        discounts.push({
            type: "welcome_reward",
            label: pricingRules.welcomeReward.label,
            amountMinor: welcomeRewardMinor,
            metadata: {}
        });
    }
    if (couponDiscountMinor > 0) {
        discounts.push({
            type: "coupon",
            label: couponLabel ?? "Coupon",
            amountMinor: couponDiscountMinor,
            metadata: couponCode ? { code: couponCode } : {}
        });
    }
    return discounts;
}
function sumLineTotals(lines: PricedOrderLine[]) {
    return lines.reduce((sum, line) => sum + line.totalMinor, 0);
}
