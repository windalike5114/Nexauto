import { z } from 'zod';
import {PricingVersionSchema} from '../commerce-validation';
export function makeFrozenPaymentParser<C extends z.ZodType, P extends z.ZodType, S extends z.ZodType>(schemas: {
    cart: C;
    pricing: P;
    shipping: S;
}) {
    const attributes = z.record(z.string(), z.union([z.string(), z.number().finite()]));
    const item = z.object({
        cartItem: schemas.cart, id: z.string(), productId: z.string(), sku: z.string(), name: z.string(),
        price: z.number().finite().nonnegative(), checkoutQuantity: z.number().int().positive().optional(),
        checkoutLineTotal: z.number().finite().nonnegative().optional(), bundleDiscount: z.number().finite().nonnegative().optional(),
        campaignDiscount: z.number().finite().nonnegative().optional(), attributes,
    });
    const vehicle = z.object({ a: z.string().nullable(), k: z.enum(['legacy', 'canonical']).nullable(), m: z.string(), d: z.string(), y: z.number().int(), make: z.string(), model: z.string(), year: z.number().int(), series: z.string(), body: z.string() }).nullable();
    const payment = z.object({ checkoutRequestId: z.string().min(1), siteUrl: z.string().url(), customerEmail: z.string().email().nullable(), shippingAddress: schemas.shipping,billingAddress:schemas.shipping.optional(), items: z.array(item).min(1).max(100), vehicle, pricing: schemas.pricing, pricingVersion:PricingVersionSchema.default('2026-07-v1'), discountPresentation:z.literal('separate').optional(),couponCode: z.string().nullable(), recordPaymentOrderId: z.literal(true).optional() });
    return (json: string) => payment.parse(JSON.parse(json));
}
