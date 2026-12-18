import type {OrderVehicleSnapshot} from '../order-vehicle';
import type {WiperConnectorSnapshot} from './wiper-connectors';

export type CheckoutDraftItem = {
    wiperSnapshot?: WiperConnectorSnapshot | null;
    vehicleSnapshot?: OrderVehicleSnapshot | null;
    cartItem: {
        lineId?: string;
        qty: number;
        category: string;
    };
    id: string;
    productId: string;
    sku: string;
    name: string;
    price: number;
    checkoutLineTotal?: number;
    bundleDiscount?: number;
    campaignDiscount?: number;
    attributes: Record<string, string | number>;
};
export type CheckoutDraftSource = {
    checkoutRequestId: string;
    items: CheckoutDraftItem[];
    customerEmail: string | null;
    currency: 'nzd';
    shippingAddress: {
        recipientName: string;
    };
    billingAddress?: {
        recipientName: string;
    };
    pricing: {
        checkoutVersion: string;
        pricingVersion: string;
        finalSubtotal: number;
    };
    rewardState: unknown;
    vehicle: {
        a: string | null;
        k: 'canonical' | 'legacy' | null;
        make: string;
        model: string;
        year: number;
    } | null;
};
