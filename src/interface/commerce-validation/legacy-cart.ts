import { z } from "zod";
import type { CartItem as LegacyCartItem } from '@/src/domain/storefront';
import { isSupportedVehicleApplicationId } from "@/lib/domain/shared";
import { AttributeRecordSchema, AttributeValueSchema, CartItemSchema, CartVehicleContextSchema } from './cart';
import type { Cart, CartItem } from '@/lib/domain/cart';
import { CheckoutShippingAddressSchema } from './shipping';
export const LegacyCartItemSchema = z
    .object({
    lineId: z.string().optional(),
    productId: z.string().trim().min(1),
    variantId: z.string().trim().min(1),
    sku: z.string().trim().min(1),
    name: z.string(),
    category: z.string(),
    qty: z.number().int().min(1).max(99),
    price: z.number().finite().nonnegative(),
    compareAtPrice:z.number().finite().nonnegative().nullable().optional(),
    regularPrice:z.number().finite().nonnegative().optional(),
    imageUrl: z.string().optional(),
    bundleEligible: z.boolean().optional(),
    bundleCategory: z.string().optional(),
    attributes: z.record(z.string(),z.union([z.string(),z.number()])).default({})
})
    .passthrough();
export const LegacyCheckoutPayloadSchema = z
    .object({
    items: z.array(LegacyCartItemSchema).min(1),
    customer: z
        .object({
        email: z.string().email().optional()
    })
        .strict()
        .optional(),
    shippingAddress: CheckoutShippingAddressSchema,
    billingAddress: CheckoutShippingAddressSchema.optional(),
    hasDifferentShippingAddress: z.boolean().optional(),
    couponCode: z.string().trim().min(1).max(64).optional(),
    welcomeRewardApplied: z.boolean().optional()
})
    .passthrough();
export type LegacyCheckoutPayload = z.infer<typeof LegacyCheckoutPayloadSchema>;
export function adaptLegacyCartItemToCanonical(item: z.infer<typeof LegacyCartItemSchema>): CartItem {
    return CartItemSchema.parse({
        product: {
            productId: item.productId,
            variantId: item.variantId,
            sku: item.sku,
            category: item.category
        },
        quantity: item.qty,
        vehicle: extractVehicleContext(item.attributes),
        selectedFitment: extractFitment(item.attributes),
        attributes: item.attributes
    });
}
export function adaptLegacyCheckoutPayload(payload: LegacyCheckoutPayload): {
    cart: Cart;
    legacyItems: LegacyCartItem[];
    customer: {
        email?: string;
    };
    shippingAddress: z.infer<typeof CheckoutShippingAddressSchema>;
    billingAddress?: z.infer<typeof CheckoutShippingAddressSchema>;
    hasDifferentShippingAddress?: boolean;
    couponCode?: string;
    welcomeRewardApplied: boolean;
} {
    const canonicalItems = payload.items.map(adaptLegacyCartItemToCanonical);
    return {
        cart: {
            items: canonicalItems,
            promotion: {
                couponCode: payload.couponCode,
                welcomeRewardRequested: payload.welcomeRewardApplied
            }
        },
        legacyItems: payload.items,
        customer: payload.customer ?? {},
        shippingAddress: payload.shippingAddress,
        billingAddress: payload.billingAddress,
        hasDifferentShippingAddress: payload.hasDifferentShippingAddress,
        couponCode: payload.couponCode,
        welcomeRewardApplied: payload.welcomeRewardApplied ?? false
    };
}
function extractVehicleContext(attributes: z.infer<typeof AttributeRecordSchema>) {
    const canonicalApplicationId = asString(attributes.vehicle_fitment_application_id);
    const legacyApplicationId = asString(attributes.vehicle_application_id);
    const applicationId = canonicalApplicationId ?? legacyApplicationId;
    const applicationKind: "canonical" | "legacy" | undefined = canonicalApplicationId ? "canonical" : legacyApplicationId ? "legacy" : undefined;
    const make = asString(attributes.vehicle_make);
    const model = asString(attributes.vehicle_model);
    const year = attributes.vehicle_year;
    const label = asString(attributes.vehicle);
    const body = asString(attributes.vehicle_body_chassis ?? attributes.vehicle_body);
    const series = asString(attributes.vehicle_series);
    const hasStructuredVehicle = Boolean(applicationId || make || model || year || body || series);
    if (!hasStructuredVehicle) {
        return label ? CartVehicleContextSchema.parse({ label }) : undefined;
    }
    if (applicationId && !isSupportedVehicleApplicationId(applicationId)) {
        throw new Error("Vehicle application id is invalid.");
    }
    return CartVehicleContextSchema.parse({
        applicationId,
        applicationKind,
        make,
        model,
        year,
        body,
        series,
        label
    });
}
function extractFitment(attributes: z.infer<typeof AttributeRecordSchema>) {
    const driverLengthIn = parseLengthIn(attributes.driver_length);
    const passengerLengthIn = parseLengthIn(attributes.passenger_length);
    const rearLengthIn = parseLengthIn(attributes.rear_length);
    const connectorCode = asString(attributes.connector_code ?? attributes.connector);
    if (!driverLengthIn && !passengerLengthIn && !rearLengthIn && !connectorCode)
        return undefined;
    return {
        driverLengthIn,
        passengerLengthIn,
        rearLengthIn,
        connectorCode
    };
}
function parseLengthIn(value: z.infer<typeof AttributeValueSchema> | undefined) {
    if (value === undefined || typeof value === "boolean")
        return undefined;
    const parsed = Number(String(value).replace(/[^0-9.]/g, ""));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}
function asString(value: z.infer<typeof AttributeValueSchema> | undefined) {
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
