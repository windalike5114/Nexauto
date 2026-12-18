export type PricingInputItem = {
    productId: string;
    variantId: string;
    sku: string;
    name: string;
    quantity: number;
    unitAmountMinor: number;
    referenceUnitAmountMinor?: number;
    regularUnitAmountMinor?: number;
    bundleEligible: boolean;
    attributes: Record<string, string | number | boolean>;
    lineId?: string | undefined;
    category?: string | undefined;
    bundleCategory?: string | undefined;
};
export type CouponBenefit = {
    code: string;
    label: string;
    percentOff?: number | undefined;
    amountOffMinor?: number | undefined;
    stackWithChristmas?: boolean;
};
export type PricingInput = {
    currency: "nzd";
    items: {
        productId: string;
        variantId: string;
        sku: string;
        name: string;
        quantity: number;
        unitAmountMinor: number;
        referenceUnitAmountMinor?: number;
    regularUnitAmountMinor?: number;
        bundleEligible: boolean;
        attributes: Record<string, string | number | boolean>;
        lineId?: string | undefined;
        category?: string | undefined;
        bundleCategory?: string | undefined;
    }[];
    customer: {
        welcomeRewardEligible: boolean;
    };
    shipping: {
        country: "NZ";
        promotionalFreeShipping: boolean;
        standardShippingMinor: number;
        address?: import('@/src/domain/shipping').ShippingDestination;
    };
    coupon?: CouponBenefit | undefined;
};
