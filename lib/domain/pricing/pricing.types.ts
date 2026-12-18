export type PricingDiscountType = "bundle" | "welcome_reward" | "coupon" | "manual";
export type PricingDiscountLine = {
    type: "bundle" | "welcome_reward" | "coupon" | "manual";
    label: string;
    amountMinor: number;
    metadata: Record<string, unknown>;
};
export type PricingLineItem = {
    productId: string;
    variantId: string;
    sku: string;
    quantity: number;
    unitAmountMinor: number;
    subtotalMinor: number;
    discountMinor: number;
    totalMinor: number;
    metadata: Record<string, unknown>;
    lineId?: string | undefined;
};
export type PricingResult = {
    currency: "nzd";
    lines: {
        productId: string;
        variantId: string;
        sku: string;
        quantity: number;
        unitAmountMinor: number;
        subtotalMinor: number;
        discountMinor: number;
        totalMinor: number;
        metadata: Record<string, unknown>;
        lineId?: string | undefined;
    }[];
    productSubtotalMinor: number;
    discounts: {
        type: "bundle" | "welcome_reward" | "coupon" | "manual";
        label: string;
        amountMinor: number;
        metadata: Record<string, unknown>;
    }[];
    discountTotalMinor: number;
    bundleDiscountMinor: number;
    welcomeRewardMinor: number;
    couponDiscountMinor: number;
    shippingMinor: number;
    taxIncludedMinor: number;
    gstIncludedMinor: number;
    grandTotalMinor: number;
};
