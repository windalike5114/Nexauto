import type { CartItem } from '@/src/domain/storefront';
import {frontWiperReferencePrice} from '@/src/domain/storefront';
import {campaignState,campaignPrice,christmas} from '@/src/domain/campaign';
import {campaignCartTotals,currentCartItem} from './campaign-cart';
import {quoteShipping, type ShippingDestination} from '@/src/domain/shipping';
import {seasonalCartTotals, type CartPricingOptions} from './seasonal-cart';
export const wiperPairPricing = {
    compareAtPrice: frontWiperReferencePrice,
    salePrice: 59.99,
    memberPrice: 54.99,
    bundleTotals: {
        2: 109.99,
        3: 149.99
    }
};
export const frontWiperPairBundle = {
    eligibleCategory: "front-wiper-pair",
    twoPairLabel: "2-Pair Bundle Applied",
    threePairLabel: "3-Pair Bundle Applied"
};
export function getWiperPairLineTotal(qty: number, unitPrice = wiperPairPricing.salePrice) {
    const safeQty = Math.max(1, Math.floor(qty));
    if (campaignState().active) return safeQty * campaignPrice({price:unitPrice,frontPair:true}).price;
    if (safeQty === 2)
        return wiperPairPricing.bundleTotals[2];
    if (safeQty === 3)
        return wiperPairPricing.bundleTotals[3];
    return safeQty * unitPrice;
}
export function getCartItemLineTotal({ productId, price, qty }: {
    productId: string;
    price: number;
    qty: number;
}) {
    if (productId === "wiper_set") {
        return getWiperPairLineTotal(qty, price);
    }
    return price * qty;
}
export function getWiperBundleSavings(qty: number, unitPrice = wiperPairPricing.salePrice) {
    if (campaignState().active) return 0;
    return Math.max(0, qty * unitPrice - getWiperPairLineTotal(qty, unitPrice));
}
export type CartPricingSummary = {
    campaignDiscount?:number;
    externalDiscount?:number;
    welcomeDiscount?:number;
    couponDiscount?:number;
    lineAmounts?:{id:string;total:number;reference:number}[];
    productsSubtotal: number;
    bundleDiscount: number;
    subtotal: number;
    eligiblePairQuantity: number;
    bundleLabel: string;
    bundleProgressMessage: string;
    bundleApplied: boolean;
};
export type OrderTotals = {
    campaignDiscount?:number;
    shippingPending?:boolean;
    shippingRemaining?:number;
    subtotal: number;
    shipping: number;
    gstIncluded: number;
    orderTotal: number;
    discount: number;
    grandTotal: number;
};
export type CartLinePricing = {
    item: CartItem;
    baseLineTotal: number;
    bundleDiscount: number;
    finalLineTotal: number;
};
export function calculateCartPricing(items: CartItem[], options: CartPricingOptions = {}): CartPricingSummary {
    if (campaignState().id === christmas.id && items.length) return seasonalCartTotals(items, options);
    if(campaignState().active)return campaignCartTotals(items);
    return calculateOrdinaryCartPricing(items);
}
export function calculateOrdinaryCartPricing(items: CartItem[]): CartPricingSummary {
    items=items.map(item => ({...item, price:item.regularPrice ?? item.price}));
    const productsSubtotal = roundMoney(items.reduce((sum, item) => sum + item.price * item.qty, 0));
    const eligibleItems = items.filter(isFrontWiperPairBundleEligible);
    const eligiblePairQuantity = eligibleItems.reduce((sum, item) => sum + item.qty, 0);
    const eligibleSubtotal = eligibleItems.reduce((sum, item) => sum + item.price * item.qty, 0);
    const bundledEligibleTotal = getBundledFrontPairTotal(eligibleItems);
    const bundleDiscount = roundMoney(Math.max(0, eligibleSubtotal - bundledEligibleTotal));
    const subtotal = roundMoney(productsSubtotal - bundleDiscount);
    const bundleLabel = eligiblePairQuantity >= 3 ? frontWiperPairBundle.threePairLabel : eligiblePairQuantity >= 2 ? frontWiperPairBundle.twoPairLabel : "";
    return {
        productsSubtotal,
        bundleDiscount,
        subtotal,
        eligiblePairQuantity,
        bundleLabel,
        bundleProgressMessage: getBundleProgressMessage(eligiblePairQuantity, bundleDiscount, bundleLabel),
        bundleApplied: bundleDiscount > 0
    };
}
export function calculateCartLinePricing(items: CartItem[]): CartLinePricing[] {
    items=items.map(currentCartItem);
    const pricing = calculateCartPricing(items);
    if (pricing.lineAmounts) return items.map((item,index) => {
        const line = pricing.lineAmounts?.[index];
        const baseLineTotal = line?.reference ?? roundMoney(item.price * item.qty);
        const finalLineTotal = line?.total ?? baseLineTotal;
        return {item,baseLineTotal,finalLineTotal,
            bundleDiscount:pricing.bundleApplied ? roundMoney(baseLineTotal-finalLineTotal) : 0};
    });
    const baseLines = items.map((item) => ({
        item,
        baseLineTotal: roundMoney(item.price * item.qty),
        bundleDiscount: 0,
        finalLineTotal: roundMoney(item.price * item.qty)
    }));
    if (pricing.bundleDiscount <= 0)
        return baseLines;
    const eligibleIndexes = baseLines
        .map((line, index) => ({ line, index }))
        .filter(({ line }) => isFrontWiperPairBundleEligible(line.item));
    const eligibleSubtotal = eligibleIndexes.reduce((sum, { line }) => sum + line.baseLineTotal, 0);
    let remainingDiscount = pricing.bundleDiscount;
    eligibleIndexes.forEach(({ line, index }, position) => {
        const isLast = position === eligibleIndexes.length - 1;
        const discount = isLast ? remainingDiscount : roundMoney((pricing.bundleDiscount * line.baseLineTotal) / eligibleSubtotal);
        remainingDiscount = roundMoney(remainingDiscount - discount);
        baseLines[index] = {
            ...line,
            bundleDiscount: discount,
            finalLineTotal: roundMoney(line.baseLineTotal - discount)
        };
    });
    return baseLines;
}
export function isFrontWiperPairBundleEligible(item: Pick<CartItem, "productId" | "bundleEligible" | "bundleCategory">) {
    return item.bundleEligible === true && item.bundleCategory === frontWiperPairBundle.eligibleCategory;
}
export function calculateOrderTotals(pricing: CartPricingSummary, couponDiscount = 0, destination?: ShippingDestination): OrderTotals {
    const discount = roundMoney(pricing.bundleDiscount + (pricing.campaignDiscount??0) + Math.max(0, pricing.externalDiscount ?? couponDiscount));
    const merchandise = roundMoney(Math.max(0, pricing.productsSubtotal - discount));
    const shipping = quoteShipping(Math.round(merchandise * 100), destination);
    const grandTotal = roundMoney(merchandise + (shipping.amountMinor ?? 0) / 100);
    return {
        subtotal: pricing.productsSubtotal,
        ...((pricing.campaignDiscount??0)>0?{campaignDiscount:pricing.campaignDiscount}:{}),
        shipping: (shipping.amountMinor ?? 0) / 100,
        shippingPending: shipping.amountMinor === null,
        shippingRemaining: shipping.remainingMinor / 100,
        gstIncluded: 0,
        orderTotal: pricing.productsSubtotal,
        discount,
        grandTotal
    };
}
function getBundledFrontPairTotal(items: CartItem[]) {
    const unitPrices = items.flatMap((item) => Array.from({ length: item.qty }, () => item.price)).sort((a, b) => b - a);
    let total = 0;
    let index = 0;
    while (unitPrices.length - index >= 3) {
        total += wiperPairPricing.bundleTotals[3];
        index += 3;
    }
    if (unitPrices.length - index === 2) {
        total += wiperPairPricing.bundleTotals[2];
        index += 2;
    }
    while (index < unitPrices.length) {
        const unitPrice = unitPrices[index];
        if (unitPrice === undefined)
            throw new Error('Wiper bundle price is missing');
        total += unitPrice;
        index += 1;
    }
    return roundMoney(total);
}
function getBundleProgressMessage(eligiblePairQuantity: number, bundleDiscount: number, bundleLabel: string) {
    if (eligiblePairQuantity <= 0)
        return "";
    if (eligiblePairQuantity === 1)
        return "Add one more front pair to unlock the 2-pair offer.";
    return `${bundleLabel} - saving ${formatPricingMoney(bundleDiscount)}.`;
}
function formatPricingMoney(value: number) {
    return new Intl.NumberFormat("en-NZ", {
        style: "currency",
        currency: "NZD"
    }).format(value);
}
function roundMoney(value: number) {
    return Math.round(value * 100) / 100;
}
