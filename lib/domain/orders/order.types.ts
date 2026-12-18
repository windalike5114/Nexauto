export type OrderStatus = "pending" | "paid" | "cancelled" | "refunded" | "failed";
export type PaymentStatus = "pending" | "paid" | "refunded" | "failed" | "requires_action";
export type FulfilmentStatus = "pending" | "adapter_selection" | "packed" | "shipped" | "delivered" | "issue";
export type RewardState = {
    requested: boolean;
    eligible: boolean;
    applied: boolean;
    amountMinor: number;
    reason: "applied" | "not_requested" | "not_authenticated" | "not_eligible" | "already_used" | "minimum_not_met" | "invalid";
};
export type OrderProductSnapshot = {
    productId: string;
    variantId: string;
    sku: string;
    name: string;
    attributes: Record<string, string | number | boolean>;
    category?: string | undefined;
    imageUrl?: string | undefined;
};
export type OrderVehicleSnapshot = {
    applicationKind?: "legacy" | "canonical" | undefined;
    make?: string | undefined;
    model?: string | undefined;
    year?: number | undefined;
    series?: string | undefined;
    body?: string | undefined;
    label?: string | undefined;
    applicationId?: string | undefined;
};
export type OrderFitmentSnapshot = {
    connectorMatchedBy: "unknown" | "system" | "admin";
    driverLengthIn?: number | undefined;
    passengerLengthIn?: number | undefined;
    rearLengthIn?: number | null | undefined;
    connectorCode?: string | undefined;
};
export type OrderCustomerSnapshot = {
    email: string;
    userId?: string | null | undefined;
    name?: string | null | undefined;
};
export type OrderShippingSnapshot = {
    amountMinor: number;
    method?: string | undefined;
    address?: {
        name?: string | null | undefined;
        line1?: string | null | undefined;
        line2?: string | null | undefined;
        city?: string | null | undefined;
        region?: string | null | undefined;
        postalCode?: string | null | undefined;
        country?: string | undefined;
    } | undefined;
};
export type OrderPaymentSnapshot = {
    provider: "stripe";
    status: "pending" | "paid" | "refunded" | "failed" | "requires_action";
    sessionId?: string | undefined;
    paymentIntentId?: string | null | undefined;
    invoiceId?: string | null | undefined;
    invoiceUrl?: string | null | undefined;
};
export type OrderPricingSnapshot = {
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
export type OrderItem = {
    product: {
        productId: string;
        variantId: string;
        sku: string;
        name: string;
        attributes: Record<string, string | number | boolean>;
        category?: string | undefined;
        imageUrl?: string | undefined;
    };
    quantity: number;
    unitAmountMinor: number;
    lineDiscountMinor: number;
    lineTotalMinor: number;
    fitment?: {
        connectorMatchedBy: "unknown" | "system" | "admin";
        driverLengthIn?: number | undefined;
        passengerLengthIn?: number | undefined;
        rearLengthIn?: number | null | undefined;
        connectorCode?: string | undefined;
    } | undefined;
    vehicle?: {
        applicationKind?: "legacy" | "canonical" | undefined;
        make?: string | undefined;
        model?: string | undefined;
        year?: number | undefined;
        series?: string | undefined;
        body?: string | undefined;
        label?: string | undefined;
        applicationId?: string | undefined;
    } | undefined;
    lineSubtotalMinor?: number | undefined;
};
export type OrderDraft = {
    checkoutVersion: "1E";
    pricingVersion: "2026-07-v1" | "2026-11-welcome-percent-v2" | "2026-11-non-gst-v3";
    customer: {
        email: string;
        userId?: string | null | undefined;
        name?: string | null | undefined;
    };
    items: {
        product: {
            productId: string;
            variantId: string;
            sku: string;
            name: string;
            attributes: Record<string, string | number | boolean>;
            category?: string | undefined;
            imageUrl?: string | undefined;
        };
        quantity: number;
        unitAmountMinor: number;
        lineDiscountMinor: number;
        lineTotalMinor: number;
        fitment?: {
            connectorMatchedBy: "unknown" | "system" | "admin";
            driverLengthIn?: number | undefined;
            passengerLengthIn?: number | undefined;
            rearLengthIn?: number | null | undefined;
            connectorCode?: string | undefined;
        } | undefined;
        vehicle?: {
            applicationKind?: "legacy" | "canonical" | undefined;
            make?: string | undefined;
            model?: string | undefined;
            year?: number | undefined;
            series?: string | undefined;
            body?: string | undefined;
            label?: string | undefined;
            applicationId?: string | undefined;
        } | undefined;
        lineSubtotalMinor?: number | undefined;
    }[];
    pricing: {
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
    currency: "nzd";
    status: "pending" | "paid" | "cancelled" | "refunded" | "failed";
    paymentStatus: "pending" | "paid" | "refunded" | "failed" | "requires_action";
    fulfilmentStatus: "pending" | "adapter_selection" | "packed" | "shipped" | "delivered" | "issue";
    orderNumber?: string | undefined;
    rewardState?: {
        requested: boolean;
        eligible: boolean;
        applied: boolean;
        amountMinor: number;
        reason: "applied" | "not_requested" | "not_authenticated" | "not_eligible" | "already_used" | "minimum_not_met" | "invalid";
    } | undefined;
    vehicle?: {
        applicationKind?: "legacy" | "canonical" | undefined;
        make?: string | undefined;
        model?: string | undefined;
        year?: number | undefined;
        series?: string | undefined;
        body?: string | undefined;
        label?: string | undefined;
        applicationId?: string | undefined;
    } | undefined;
    shipping?: {
        amountMinor: number;
        method?: string | undefined;
        address?: {
            name?: string | null | undefined;
            line1?: string | null | undefined;
            line2?: string | null | undefined;
            city?: string | null | undefined;
            region?: string | null | undefined;
            postalCode?: string | null | undefined;
            country?: string | undefined;
        } | undefined;
    } | undefined;
};
export type Order = {
    checkoutVersion: "1E";
    pricingVersion: "2026-07-v1" | "2026-11-welcome-percent-v2" | "2026-11-non-gst-v3";
    customer: {
        email: string;
        userId?: string | null | undefined;
        name?: string | null | undefined;
    };
    items: {
        product: {
            productId: string;
            variantId: string;
            sku: string;
            name: string;
            attributes: Record<string, string | number | boolean>;
            category?: string | undefined;
            imageUrl?: string | undefined;
        };
        quantity: number;
        unitAmountMinor: number;
        lineDiscountMinor: number;
        lineTotalMinor: number;
        fitment?: {
            connectorMatchedBy: "unknown" | "system" | "admin";
            driverLengthIn?: number | undefined;
            passengerLengthIn?: number | undefined;
            rearLengthIn?: number | null | undefined;
            connectorCode?: string | undefined;
        } | undefined;
        vehicle?: {
            applicationKind?: "legacy" | "canonical" | undefined;
            make?: string | undefined;
            model?: string | undefined;
            year?: number | undefined;
            series?: string | undefined;
            body?: string | undefined;
            label?: string | undefined;
            applicationId?: string | undefined;
        } | undefined;
        lineSubtotalMinor?: number | undefined;
    }[];
    pricing: {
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
    currency: "nzd";
    status: "pending" | "paid" | "cancelled" | "refunded" | "failed";
    paymentStatus: "pending" | "paid" | "refunded" | "failed" | "requires_action";
    fulfilmentStatus: "pending" | "adapter_selection" | "packed" | "shipped" | "delivered" | "issue";
    id: string;
    orderNumber: string;
    createdAt: string;
    rewardState?: {
        requested: boolean;
        eligible: boolean;
        applied: boolean;
        amountMinor: number;
        reason: "applied" | "not_requested" | "not_authenticated" | "not_eligible" | "already_used" | "minimum_not_met" | "invalid";
    } | undefined;
    vehicle?: {
        applicationKind?: "legacy" | "canonical" | undefined;
        make?: string | undefined;
        model?: string | undefined;
        year?: number | undefined;
        series?: string | undefined;
        body?: string | undefined;
        label?: string | undefined;
        applicationId?: string | undefined;
    } | undefined;
    shipping?: {
        amountMinor: number;
        method?: string | undefined;
        address?: {
            name?: string | null | undefined;
            line1?: string | null | undefined;
            line2?: string | null | undefined;
            city?: string | null | undefined;
            region?: string | null | undefined;
            postalCode?: string | null | undefined;
            country?: string | undefined;
        } | undefined;
    } | undefined;
    payment?: {
        provider: "stripe";
        status: "pending" | "paid" | "refunded" | "failed" | "requires_action";
        sessionId?: string | undefined;
        paymentIntentId?: string | null | undefined;
        invoiceId?: string | null | undefined;
        invoiceUrl?: string | null | undefined;
    } | undefined;
    updatedAt?: string | undefined;
};
