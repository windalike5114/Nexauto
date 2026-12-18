import {checkoutSelections} from '../checkout-selection';
import {productReader,bulbReader,wiperReader} from '../storefront-read';
import {resolveCommercialCart} from '@/lib/queries/commercial-cart';
import Stripe from 'stripe';
import { z } from 'zod';
import { PricingResultSchema } from '@/src/interface/commerce-validation';
import { LegacyCartItemSchema } from '@/src/interface/commerce-validation';
import { CheckoutShippingAddressSchema } from '@/src/interface/commerce-validation';
import { createSupabaseAdminClient } from '@/src/infrastructure/di/database';
import {createSessionClient as createClient} from '@/src/infrastructure/di/session-server';
import { validateCheckoutRequest } from '@/src/interface/commerce-validation';
import {hasProjectSessionCookie} from '@/src/interface/auth';
import {prepareCheckout} from "@/lib/application/checkout/create-checkout-session";
import {type CheckoutServiceDependencies} from "@/lib/domain/checkout";
import { createSupabaseCheckoutProductRepository } from '@/lib/infrastructure/supabase/checkout-product.repository';
import { checkoutCustomers } from '../account-commerce';
import { createStripeCheckoutSessionAdapter } from '@/lib/infrastructure/stripe/create-checkout-session';
import { createStripeCouponAdapter } from '@/lib/infrastructure/stripe/coupon.adapter';
import { canonicalCheckout,checkoutReturnOrigin,checkoutCustomer } from '../../../domain/checkout';
import { makeDurableCheckout } from '../../../application/checkout';
import { makeCheckoutPost, CheckoutRequestFailure, makeFrozenPaymentParser } from '../../../interface/checkout';
import { buildCheckoutDraft, makeCheckoutAttemptRepository } from '../../checkout';
import { quotaHash, quotaSession, quotaSecret } from '../../quota';
import { checkoutFailureCategory } from '../../../domain/site-analytics';
import { queueCheckoutAnalytics } from '../site-analytics';
import {saveCapiCheckout} from '../meta-capi';
import {linkCheckoutProgress} from '../checkout-progress';
const unavailableOrders: CheckoutServiceDependencies['orders'] = { async createPendingOrder() { throw new Error('Legacy persistence disabled'); }, async attachStripeSession() { throw new Error('Legacy persistence disabled'); }, async markCheckoutSessionFailed() { throw new Error('Legacy persistence disabled'); } };
const parseFrozenPayment = makeFrozenPaymentParser({
    cart: LegacyCartItemSchema.extend({ attributes: z.record(z.string(), z.union([z.string(), z.number().finite()])) }),
    pricing: PricingResultSchema, shipping: CheckoutShippingAddressSchema,
});
function checkoutDatabase() { const client = createSupabaseAdminClient(); if (!client)
    throw new Error('Checkout storage unavailable'); return client; }
type CheckoutDiagnostics = {orderId: string | null; reason: string | null};
function paymentWithDiagnostics(payments: CheckoutServiceDependencies['payments'], diagnostics: CheckoutDiagnostics, request: Request) {
    return async (json: string, orderId: string, orderNumber: string | null, expiresAt: number) => {
        diagnostics.orderId = orderId;
        try {
            const frozen = parseFrozenPayment(json);
            await saveCapiCheckout(request, orderId, {email: frozen.customerEmail,
                phone: frozen.shippingAddress.phone, skus: frozen.items.map(item => item.sku)});
            return await payments.createCheckoutSession({ ...frozen, orderId, orderNumber, expiresAt });
        } catch (error) {
            diagnostics.reason = 'PAYMENT_SESSION_CREATION_FAILED';
            throw error;
        }
    };
}
async function checkoutContext(request: Request) {
    const origin = checkoutReturnOrigin(request.url,process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',process.env.VERCEL_ENV === 'production');
    if (!origin.ok) throw new Error(origin.error);
    const client = await createClient();
    const { data: { user }, error } = await client.auth.getUser();
    if (error && hasProjectSessionCookie(request.headers.get('cookie'),process.env.NEXT_PUBLIC_SUPABASE_URL??''))
        throw new Error('Authentication unavailable');
    const secret = quotaSecret(), session = await quotaSession(request, secret);
    if (!user && session.setCookie)
        throw new CheckoutRequestFailure('CHECKOUT_SESSION_REQUIRED', session.setCookie);
    return {origin: origin.value, user, secret, session};
}
export const checkoutPOST = makeCheckoutPost({
    submitted: request => queueCheckoutAnalytics(request, {name:'checkout_submitted', orderId:null, reason:null}),
    failed(category, request, error) {
        console.error('checkout.failed', { category });
        const diagnostics = error instanceof CheckoutRequestFailure ? error.diagnostics : undefined;
        queueCheckoutAnalytics(request, {
            name:'checkout_error', orderId:diagnostics?.orderId ?? null,
            reason:diagnostics?.reason ?? checkoutFailureCategory(error instanceof Error ? error.message : null),
        });
    },
    parse(body) { const parsed = validateCheckoutRequest(body); return parsed.ok && parsed.data.legacyItems.length <= 100 ? parsed.data : null; },
    async start(payload, request) {
        const {origin, user, secret, session} = await checkoutContext(request);
        const command = { checkoutRequestId: request.headers.get('x-checkout-request-id') ?? crypto.randomUUID(), items: payload.legacyItems, shippingAddress: payload.shippingAddress,
            billingAddress: payload.billingAddress ?? payload.shippingAddress,
            couponCode: payload.couponCode, welcomeRewardApplied: payload.welcomeRewardApplied,
            customer: checkoutCustomer(user?{id:user.id,email:user.email??null,emailVerified:Boolean(user.email_confirmed_at),registeredAt:user.created_at}:null,payload.customer.email),siteUrl:origin };
        const identity = { subjectHash: await quotaHash(secret, 'checkout-subject', user ? `user:${user.id}` : `guest:${session.id}`), requestKey: command.checkoutRequestId,
            requestHash: await quotaHash(secret, 'checkout-content', canonicalCheckout({ ...command, checkoutRequestId: undefined })) };
        const stripeKey = process.env.STRIPE_SECRET_KEY;
        if (!stripeKey)
            throw new Error('Payment unavailable');
        const stripe = new Stripe(stripeKey), payments = createStripeCheckoutSessionAdapter(stripe);
        const diagnostics: CheckoutDiagnostics = {orderId:null, reason:null};
        const checkout = makeDurableCheckout({ repository: makeCheckoutAttemptRepository(checkoutDatabase), now: Date.now,
            pay: paymentWithDiagnostics(payments, diagnostics, request),
        });
        const result = await checkout(identity, async () => {
            const products=createSupabaseCheckoutProductRepository({database:checkoutDatabase,
                products:productReader,bulbs:bulbReader,wipers:wiperReader,commercial:resolveCommercialCart,
                allowTestProduct:process.env.NODE_ENV !== "production" && process.env.ENABLE_CHECKOUT_TEST_PRODUCT === "true"});
            const prepared = await prepareCheckout(command, { selections:checkoutSelections,products, customers: checkoutCustomers, orders: unavailableOrders, coupons: createStripeCouponAdapter(stripe), payments, logger: { info() { }, error() { } } });
            if(!prepared.ok){
                diagnostics.reason = checkoutFailureCategory(prepared.error.code);
                throw prepared.error;
            }
            return buildCheckoutDraft(prepared.value.pendingOrderInput, {...prepared.value.paymentInput,hasDifferentShippingAddress:payload.hasDifferentShippingAddress,recordPaymentOrderId:true});
        });
        if (!result.ok)
            throw new CheckoutRequestFailure(result.error.code, session.setCookie, {
                orderId: diagnostics.orderId, reason: diagnostics.reason ?? result.error.code,
            });
        queueCheckoutAnalytics(request, {name:'payment_session_created', orderId:result.value.orderId, reason:null},
            `session:${result.value.orderId}`);
        await linkCheckoutProgress(identity.subjectHash, request.headers.get('x-checkout-progress-revision'), result.value.orderId);
        return { url: result.value.checkoutUrl, setCookie: session.setCookie };
    }
});
export async function checkoutIdentityGET(request: Request) {
    if (request.headers.get('sec-fetch-site') === 'cross-site')
        return Response.json({ error: 'Cross-site checkout is not allowed.' }, { status: 403 });
    try {
        const session = await quotaSession(request, quotaSecret());
        return Response.json({ ready: true }, { headers: { 'Cache-Control': 'private, no-store', ...(session.setCookie ? { 'Set-Cookie': session.setCookie } : {}) } });
    }
    catch {
        return Response.json({ error: 'Checkout session unavailable.' }, { status: 503, headers: { 'Cache-Control': 'private, no-store' } });
    }
}
