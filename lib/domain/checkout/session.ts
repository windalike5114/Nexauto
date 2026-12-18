import type {CartItem} from '@/src/domain/storefront';
import type {CouponBenefit,CalculatedOrderPricing} from '@/lib/domain/pricing';
import type {CheckoutShippingAddress} from './shipping-address';
import type {RewardState,PricingVersion} from './contracts';
import type {toLegacyVehicleSnapshot} from './vehicle-context';
import type {CheckoutSelectionRepository} from './selection';
import type {OrderVehicleSnapshot} from '@/src/domain/order-vehicle';
import type {WiperConnectorSnapshot} from '@/src/domain/checkout';
export type TrustedCheckoutItem = {
    wiperSnapshot?: WiperConnectorSnapshot | null;
    vehicleSnapshot?: OrderVehicleSnapshot | null;
    cartItem: CartItem;
    id: string;
    productId: string;
    sku: string;
    name: string;
    price: number;
    checkoutQuantity?: number;
    checkoutLineTotal?: number;
    bundleDiscount?: number;
    campaignDiscount?: number;
    attributes: Record<string, string | number>;
};
export type TrustedCartItem = CartItem;
export type CheckoutProductRepository = {
    loadTrustedCartItems(items: CartItem[]): Promise<TrustedCartItem[]>;
};
export type CheckoutCustomerRepository = {
    hasExistingOrders(email: string): Promise<boolean>;
};
export type CheckoutOrderRepository = {
    createPendingOrder(input: PendingCheckoutOrderInput): Promise<{
        id: string;
        orderNumber: string | null;
    }>;
    attachStripeSession(orderId: string, stripeSessionId: string): Promise<void>;
    markCheckoutSessionFailed(orderId: string, reason: string): Promise<void>;
};
export type CheckoutCouponAdapter = {
    resolveCoupon(code: string): Promise<CouponBenefit | null>;
};
export type CheckoutPaymentAdapter = {
    createCheckoutSession(input: StripeCheckoutSessionAdapterInput): Promise<{
        sessionId: string;
        checkoutUrl: string;
    }>;
};
export type CheckoutLogger = {
    info(message: string, context?: Record<string, unknown>): void;
    error(message: string, context?: Record<string, unknown>): void;
};
export type CheckoutServiceDependencies = {
    selections?:CheckoutSelectionRepository;
    products: CheckoutProductRepository;
    customers: CheckoutCustomerRepository;
    orders: CheckoutOrderRepository;
    coupons: CheckoutCouponAdapter;
    payments: CheckoutPaymentAdapter;
    logger?: CheckoutLogger;
};
export type PendingCheckoutOrderInput = {
    checkoutRequestId: string;
    items: TrustedCheckoutItem[];
    customerEmail: string | null;
    shippingAddress: CheckoutShippingAddress;
    billingAddress?: CheckoutShippingAddress;
    vehicle: ReturnType<typeof toLegacyVehicleSnapshot>;
    currency: "nzd";
    pricing: {
        checkoutVersion: string;
        pricingVersion: string;
        productsSubtotal: number;
        merchandiseSubtotal: number;
        bundleDiscount: number;
        campaignDiscount?: number;
        campaignId?: string;
        welcomeRewardDiscount: number;
        rewardDiscount: number;
        couponDiscount: number;
        shipping: number;
        shippingAmount: number;
        gstIncluded: number;
        taxAmount: number;
        finalSubtotal: number;
        total: number;
        couponCode: string | null;
    };
    rewardState: RewardState;
};
export type StripeCheckoutSessionAdapterInput = {
    checkoutRequestId: string;
    orderId: string;
    orderNumber: string | null;
    siteUrl: string;
    customerEmail: string | null;
    stripeCustomerId?: string;
    checkoutDiscountCouponId?: string;
    discountPresentation?: 'separate';
    recordPaymentOrderId?: true | undefined;
    expiresAt?: number;
    pricingVersion?: PricingVersion;
    shippingAddress: CheckoutShippingAddress;
    billingAddress?: CheckoutShippingAddress;
    items: TrustedCheckoutItem[];
    vehicle: ReturnType<typeof toLegacyVehicleSnapshot>;
    pricing: CalculatedOrderPricing["result"];
    couponCode: string | null;
};
