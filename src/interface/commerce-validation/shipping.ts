import { z } from "zod";
import {MAX_DELIVERY_NOTES_LENGTH} from '@/src/domain/checkout';
import {addyAddressSchema} from '../address-search';
export const CheckoutShippingAddressSchema = z
    .object({
    recipientName: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(7).max(40),
    line1: z.string().trim().min(3).max(160),
    line2: z.string().trim().max(160).optional(),
    suburb: z.string().trim().max(80).optional(),
    city: z.string().trim().min(2).max(80),
    region: z.string().trim().max(80).optional(),
    postcode: z.string().trim().regex(/^\d{4}$/, 'Enter a four-digit New Zealand postcode.'),
    country: z.literal("NZ"),
    source: z.enum(["geoapify", "manual", "saved", "addy"]).optional(),
    addy: addyAddressSchema.optional(),
    formatted: z.string().trim().max(240).optional(),
    placeId: z.string().trim().max(200).optional(),
    deliveryNotes: z.string().trim().max(MAX_DELIVERY_NOTES_LENGTH).optional(),
    addressType: z.enum(['residential', 'commercial']).optional(),
    signatureRequired: z.boolean().optional()
})
    .strict();
