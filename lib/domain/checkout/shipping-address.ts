import type {AddyAddress} from '@/src/domain/address-search';
export type CheckoutShippingAddress = {
    recipientName: string;
    phone: string;
    line1: string;
    city: string;
    postcode: string;
    country: "NZ";
    line2?: string | undefined;
    suburb?: string | undefined;
    region?: string | undefined;
    source?: "manual" | "geoapify" | "saved" | "addy" | undefined;
    addy?: AddyAddress | undefined;
    formatted?: string | undefined;
    placeId?: string | undefined;
    deliveryNotes?: string | undefined;
    addressType?: 'residential' | 'commercial' | undefined;
    signatureRequired?: boolean | undefined;
};
