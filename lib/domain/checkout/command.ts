import type { CartItem } from '@/src/domain/storefront';
import type { CheckoutShippingAddress } from '@/lib/domain/checkout';
export type CheckoutCustomerContext = {
    email: string | null;
    userId?: string | null;
    registeredAt?: string;
};
export type CreateCheckoutCommand = {
    checkoutRequestId: string;
    items: CartItem[];
    shippingAddress: CheckoutShippingAddress;
    billingAddress?: CheckoutShippingAddress;
    couponCode?: string;
    welcomeRewardApplied: boolean;
    customer: CheckoutCustomerContext;
    siteUrl: string;
};
