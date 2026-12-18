import {success,failure} from './helpers/result';
import test from "node:test";
import { mockRegularTradingDate } from './helpers/regular-trading-date';
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {createCheckoutSession} from "../lib/application/checkout/create-checkout-session";
import {type CheckoutServiceDependencies, type PendingCheckoutOrderInput} from "@/lib/domain/checkout";
import { buildStripeSessionParams, createStripeCheckoutSessionAdapter, getStripeLineAmountTotal } from "../lib/infrastructure/stripe/create-checkout-session";
import type { CartItem } from '@/src/domain/storefront';
const vehicleApplicationId = "e8122c4c-8844-42cc-bc17-dc7117abd24c";
const shippingAddress = {
    recipientName: "Buyer One",
    phone: "0211234567",
    line1: "12 Queen Street",
    suburb: "Auckland Central",
    city: "Auckland",
    region: "Auckland",
    postcode: "1010",
    country: "NZ" as const,
    source: "manual" as const
};
function cartFrontPair(sku = "WPFP2418", vehicle = "Toyota Hilux 2018"): CartItem {
    return {
        productId: "wiper_set",
        variantId: `set-${sku}`,
        sku,
        name: `Client ${sku}`,
        category: "wiper",
        qty: 1,
        price: 1,
        bundleEligible: true,
        bundleCategory: "front-wiper-pair",
        attributes: {
            vehicle,
            vehicle_application_id: vehicleApplicationId,
            vehicle_make: vehicle.split(" ")[0],
            vehicle_model: vehicle.split(" ").slice(1, -1).join(" "),
            vehicle_year: Number(vehicle.split(" ").at(-1)),
            vehicle_body_chassis: "AN10 / AN20 / AN30 · Double Cab · 2005–2015",
            driver_length: "24\"",
            passenger_length: "18\""
        }
    };
}
function trustedFrontPair(item: CartItem): CartItem {
    return {
        ...item,
        name: `Premium Front Wiper Blade Pair ${item.sku}`,
        price: 59.99,
        bundleEligible: true,
        bundleCategory: "front-wiper-pair"
    };
}
function baseDependencies(overrides: Partial<CheckoutServiceDependencies> = {}) {
    const persisted: {
        pendingOrders: PendingCheckoutOrderInput[];
        attached: string[];
        failed: string[];
    } = {
        pendingOrders: [],
        attached: [],
        failed: []
    };
    const dependencies: CheckoutServiceDependencies = {
        products: {
            async loadTrustedCartItems(items) {
                return items.map(trustedFrontPair);
            }
        },
        customers: {
            async hasExistingOrders() {
                return false;
            }
        },
        orders: {
            async createPendingOrder(input) {
                persisted.pendingOrders.push(input);
                return { id: "order-1", orderNumber: "NEX00001" };
            },
            async attachStripeSession(_orderId, stripeSessionId) {
                persisted.attached.push(stripeSessionId);
            },
            async markCheckoutSessionFailed(orderId) {
                persisted.failed.push(orderId);
            }
        },
        coupons: {
            async resolveCoupon(code) {
                if (code === "BAD")
                    return null;
                return code ? { code, label: "NZD 10.00 off", amountOffMinor: 1000 } : null;
            }
        },
        payments: {
            async createCheckoutSession() {
                return { sessionId: "cs_test_1", checkoutUrl: "https://checkout.stripe.test/session" };
            }
        },
        logger: {
            info() { },
            error() { }
        },
        ...overrides
    };
    return { dependencies, persisted };
}
async function runCheckout(dependencies: CheckoutServiceDependencies, overrides: Partial<Parameters<typeof createCheckoutSession>[0]> = {}) {
    return createCheckoutSession({
        checkoutRequestId: "checkout-request-1",
        items: [cartFrontPair()],
        couponCode: undefined,
        welcomeRewardApplied: false,
        customer: {
            email: null
        },
        shippingAddress,
        siteUrl: "https://nexautoparts.co.nz",
        ...overrides
    }, dependencies);
}
mockRegularTradingDate();

test("successful guest checkout returns checkout URL", async () => {
    const { dependencies, persisted } = baseDependencies();
    const result = success(await runCheckout(dependencies));
    assert.equal(result.checkoutUrl, "https://checkout.stripe.test/session");
    assert.equal(persisted.pendingOrders[0].customerEmail, null);
    assert.deepEqual(persisted.pendingOrders[0].shippingAddress, shippingAddress);
    assert.equal(persisted.attached[0], "cs_test_1");
});
test("successful authenticated checkout preserves customer email", async () => {
    const { dependencies, persisted } = baseDependencies();
    success(await runCheckout(dependencies, { customer: { email: "buyer@example.co.nz" } }));
    assert.equal(persisted.pendingOrders[0].customerEmail, "buyer@example.co.nz");
});
test("product not found is surfaced as safe product unavailable error", async () => {
    const { dependencies } = baseDependencies({
        products: {
            async loadTrustedCartItems() {
                throw new Error("raw database product error");
            }
        }
    });
    await assert.match(failure(await runCheckout(dependencies)).message,/One or more cart items are no longer available/);
});
test("invalid quantity is rejected by pricing", async () => {
    const { dependencies } = baseDependencies();
    await assert.match(failure(await runCheckout(dependencies, { items: [{ ...cartFrontPair(), qty: 0 }] })).message,/Pricing failed|quantity/i);
});
test("server price overrides client price", async () => {
    const { dependencies, persisted } = baseDependencies();
    success(await runCheckout(dependencies, { items: [{ ...cartFrontPair(), price: 9999 }] }));
    assert.equal(persisted.pendingOrders[0].pricing.productsSubtotal, 59.99);
});
test("bundle pricing applies for two eligible pairs", async () => {
    const { dependencies, persisted } = baseDependencies();
    success(await runCheckout(dependencies, { items: [cartFrontPair("WPFP2418"), cartFrontPair("WPFP2418")] }));
    assert.equal(persisted.pendingOrders[0].pricing.bundleDiscount, 9.99);
});
test("different pair SKUs qualify for bundle", async () => {
    const { dependencies, persisted } = baseDependencies();
    success(await runCheckout(dependencies, { items: [cartFrontPair("WPFP2418"), cartFrontPair("WPFP2216")] }));
    assert.equal(persisted.pendingOrders[0].pricing.finalSubtotal, 109.99);
});
test("welcome reward eligible applies discount", async () => {
    const { dependencies, persisted } = baseDependencies();
    success(await runCheckout(dependencies, {
        welcomeRewardApplied: true,
        customer: { email: "new@example.co.nz", userId: "registered-user" }
    }));
    assert.equal(persisted.pendingOrders[0].pricing.welcomeRewardDiscount, 6);
});
test("welcome reward not eligible does not apply discount", async () => {
    const { dependencies, persisted } = baseDependencies({
        customers: {
            async hasExistingOrders() {
                return true;
            }
        }
    });
    success(await runCheckout(dependencies, {
        welcomeRewardApplied: true,
        customer: { email: "old@example.co.nz", userId: "registered-user" }
    }));
    assert.equal(persisted.pendingOrders[0].pricing.welcomeRewardDiscount, 0);
});
test("guest cannot claim a registration coupon by supplying an unused email", async () => {
    const {dependencies,persisted}=baseDependencies({customers:{hasExistingOrders:async()=>{throw Error('Guest must not be eligible');}}});
    success(await runCheckout(dependencies,{welcomeRewardApplied:true,customer:{email:'unused@example.invalid'}}));
    assert.equal(persisted.pendingOrders[0].pricing.welcomeRewardDiscount,0);
    assert.equal(persisted.pendingOrders[0].rewardState.reason,'not_authenticated');
});
test("percentage welcome coupon uses trusted prices and Stripe receives the exact discounted total", async () => {
    const {dependencies,persisted}=baseDependencies({payments:{async createCheckoutSession(input){
        const params=buildStripeSessionParams({...input,checkoutDiscountCouponId:'coupon_synthetic'});
        assert.equal(input.pricing.welcomeRewardMinor,1100);
        assert.equal(getStripeLineAmountTotal(input.items),9899);
        assert.deepEqual(params.discounts,[{coupon:'coupon_synthetic'}]);
        assert.equal(params.line_items?.reduce((sum,line)=>sum+(line.price_data?.unit_amount??0)*(line.quantity??1),0),11998);
        assert.equal(input.pricing.discountTotalMinor,2099);
        assert.equal(params.metadata?.pricing_version,'2026-12-shipping-v4');
        return {sessionId:'cs_test_coupon',checkoutUrl:'https://checkout.stripe.test/coupon'};
    }}});
    success(await runCheckout(dependencies,{welcomeRewardApplied:true,customer:{email:'new@example.invalid',userId:'registered-user'},
        items:[cartFrontPair('A'),cartFrontPair('B')]}));
    assert.equal(persisted.pendingOrders[0].pricing.finalSubtotal,98.99);
});
test("valid coupon applies discount", async () => {
    const { dependencies, persisted } = baseDependencies();
    success(await runCheckout(dependencies, { couponCode: "SAVE10" }));
    assert.equal(persisted.pendingOrders[0].pricing.couponDiscount, 10);
});
test("invalid coupon throws safe coupon error", async () => {
    const { dependencies } = baseDependencies();
    await assert.match(failure(await runCheckout(dependencies, { couponCode: "BAD" })).message,/Coupon code is not valid/);
});
test("free shipping remains zero", async () => {
    const { dependencies, persisted } = baseDependencies();
    success(await runCheckout(dependencies));
    assert.equal(persisted.pendingOrders[0].pricing.shipping, 0);
});
test("pending order creation failure stops before Stripe session", async () => {
    let stripeCalled = false;
    const { dependencies } = baseDependencies({
        orders: {
            async createPendingOrder() {
                throw new Error("insert failed");
            },
            async attachStripeSession() { },
            async markCheckoutSessionFailed() { }
        },
        payments: {
            async createCheckoutSession() {
                stripeCalled = true;
                return { sessionId: "cs_test", checkoutUrl: "https://checkout.test" };
            }
        }
    });
    await assert.match(failure(await runCheckout(dependencies)).message,/Pending order creation failed/);
    assert.equal(stripeCalled, false);
});
test("Stripe session creation failure marks pending order failed", async () => {
    const { dependencies, persisted } = baseDependencies({
        payments: {
            async createCheckoutSession() {
                throw new Error("stripe unavailable");
            }
        }
    });
    await assert.match(failure(await runCheckout(dependencies)).message,/Stripe checkout session creation failed/);
    assert.deepEqual(persisted.failed, ["order-1"]);
});
test("Stripe session reference persistence failure is controlled", async () => {
    const { dependencies } = baseDependencies({
        orders: {
            async createPendingOrder(input) {
                return { id: input.checkoutRequestId, orderNumber: "NEX00001" };
            },
            async attachStripeSession() {
                throw new Error("update failed");
            },
            async markCheckoutSessionFailed() { }
        }
    });
    await assert.match(failure(await runCheckout(dependencies)).message,/Could not attach Stripe session/);
});
test("duplicate checkout request uses same checkout request id", async () => {
    const { dependencies } = baseDependencies();
    const first = success(await runCheckout(dependencies, { checkoutRequestId: "same-request" }));
    const second = success(await runCheckout(dependencies, { checkoutRequestId: "same-request" }));
    assert.equal(first.checkoutRequestId, second.checkoutRequestId);
});
test("idempotent retry passes stable request id to payment adapter context", async () => {
    let capturedRequestId = "";
    const { dependencies } = baseDependencies({
        payments: {
            async createCheckoutSession(input) {
                capturedRequestId = input.checkoutRequestId;
                return { sessionId: "cs_test", checkoutUrl: "https://checkout.test" };
            }
        }
    });
    success(await runCheckout(dependencies, { checkoutRequestId: "retry-1" }));
    assert.equal(capturedRequestId, "retry-1");
});
test("Stripe adapter uses pending order id as the Stripe idempotency key", async () => {
    let capturedIdempotencyKey = "";
    const stripe = {
        customers: {
            async create() {
                return { id: "cus_test_1" };
            }
        },
        checkout: {
            sessions: {
                async create(_params: unknown, options: {
                    idempotencyKey?: string;
                }) {
                    capturedIdempotencyKey = options.idempotencyKey ?? "";
                    return { id: "cs_test_1", url: "https://checkout.stripe.test/session" };
                }
            }
        }
    };
    const adapter = createStripeCheckoutSessionAdapter(stripe as never);
    const cartItem = trustedFrontPair(cartFrontPair());
    await adapter.createCheckoutSession({
        checkoutRequestId: "same-request",
        orderId: "order-unique-1",
        orderNumber: "NEX00001",
        siteUrl: "https://nexautoparts.co.nz",
        customerEmail: null,
        shippingAddress,
        items: [
            {
                cartItem,
                id: cartItem.variantId,
                productId: cartItem.productId,
                sku: cartItem.sku,
                name: cartItem.name,
                price: cartItem.price,
                attributes: cartItem.attributes
            }
        ],
        vehicle: null,
        pricing: {
            productSubtotalMinor: 5999,
            bundleDiscountMinor: 0,
            welcomeRewardMinor: 0,
            couponDiscountMinor: 0,
            shippingMinor: 0,
            gstIncludedMinor: 782,
            grandTotalMinor: 5999
        },
        couponCode: null
    });
    assert.equal(capturedIdempotencyKey, "order-unique-1");
});
test("Stripe adapter creates an English customer with the pre-collected delivery address", async () => {
    let capturedCustomer: Record<string, unknown> | null = null;
    let capturedCustomerIdempotencyKey = "";
    let capturedSessionParams: ReturnType<typeof buildStripeSessionParams> | null = null;
    const stripe = {
        customers: {
            async create(params: Record<string, unknown>, options: {
                idempotencyKey?: string;
            }) {
                capturedCustomer = params;
                capturedCustomerIdempotencyKey = options.idempotencyKey ?? "";
                return { id: "cus_test_1" };
            }
        },
        checkout: {
            sessions: {
                async create(params: ReturnType<typeof buildStripeSessionParams>) {
                    capturedSessionParams = params;
                    return { id: "cs_test_1", url: "https://checkout.stripe.test/session" };
                }
            }
        }
    };
    const adapter = createStripeCheckoutSessionAdapter(stripe as never);
    const cartItem = trustedFrontPair(cartFrontPair());
    await adapter.createCheckoutSession({
        checkoutRequestId: "request-1",
        orderId: "order-1",
        orderNumber: "NEX00001",
        siteUrl: "https://nexautoparts.co.nz",
        customerEmail: "buyer@example.co.nz",
        pricingVersion: "2026-11-non-gst-v3",
        shippingAddress,
        items: [
            {
                cartItem,
                id: cartItem.variantId,
                productId: cartItem.productId,
                sku: cartItem.sku,
                name: cartItem.name,
                price: cartItem.price,
                attributes: cartItem.attributes
            }
        ],
        vehicle: null,
        pricing: {
            productSubtotalMinor: 5999,
            bundleDiscountMinor: 0,
            welcomeRewardMinor: 0,
            couponDiscountMinor: 0,
            shippingMinor: 0,
            gstIncludedMinor: 782,
            grandTotalMinor: 5999
        },
        couponCode: null
    });
    assert.equal(capturedCustomerIdempotencyKey, "customer:order-1");
    assert.equal(capturedCustomer?.email, "buyer@example.co.nz");
    assert.deepEqual(capturedCustomer?.preferred_locales, ["en"]);
    assert.deepEqual(capturedCustomer?.address, {
        line1: "12 Queen Street",
        line2: "Auckland Central",
        city: "Auckland",
        state: "Auckland",
        postal_code: "1010",
        country: "NZ"
    });
    assert.equal(capturedSessionParams?.customer, "cus_test_1");
    assert.equal(capturedSessionParams?.customer_email, undefined);
    assert.equal(capturedSessionParams?.billing_address_collection, "auto");
});
test("canonical order draft preserves product, vehicle, and pricing snapshots", async () => {
    const { dependencies, persisted } = baseDependencies();
    success(await runCheckout(dependencies));
    const draft = persisted.pendingOrders[0];
    assert.equal(draft.items[0].name, "Premium Front Wiper Blade Pair WPFP2418");
    assert.equal(draft.vehicle?.make, "Toyota");
    assert.equal(draft.vehicle?.body, "AN10 / AN20 / AN30 · Double Cab · 2005–2015");
    assert.equal(draft.pricing.productsSubtotal, 59.99);
    assert.equal(draft.pricing.checkoutVersion, "1E");
    assert.equal(draft.pricing.pricingVersion, "2026-12-shipping-v4");
    assert.equal(draft.pricing.gstIncluded, 0);
    assert.equal(draft.pricing.taxAmount, 0);
    assert.equal(draft.rewardState.reason, "not_requested");
});
test("reward state records applied welcome reward without trusting client amount", async () => {
    const { dependencies, persisted } = baseDependencies();
    success(await runCheckout(dependencies, {
        welcomeRewardApplied: true,
        customer: { email: "new@example.co.nz", userId: "registered-user" }
    }));
    assert.deepEqual(persisted.pendingOrders[0].rewardState, {
        requested: true,
        eligible: true,
        applied: true,
        amountMinor: 600,
        reason: "applied"
    });
});
test("Stripe adapter converts PricingResult to matching Stripe amount", async () => {
    let adapterInput: Parameters<typeof buildStripeSessionParams>[0] | null = null;
    const { dependencies } = baseDependencies({
        payments: {
            async createCheckoutSession(input) {
                adapterInput = input;
                return { sessionId: "cs_test", checkoutUrl: "https://checkout.test" };
            }
        }
    });
    success(await runCheckout(dependencies));
    assert(adapterInput);
    const params = buildStripeSessionParams(adapterInput);
    assert.equal(params.line_items?.[0]?.price_data?.unit_amount, 5999);
    assert.equal(getStripeLineAmountTotal(adapterInput.items), adapterInput.pricing.grandTotalMinor);
});
test("Stripe metadata mapping is stable and compact", async () => {
    let adapterInput: Parameters<typeof buildStripeSessionParams>[0] | null = null;
    const { dependencies } = baseDependencies({
        payments: {
            async createCheckoutSession(input) {
                adapterInput = input;
                return { sessionId: "cs_test", checkoutUrl: "https://checkout.test" };
            }
        }
    });
    success(await runCheckout(dependencies));
    assert(adapterInput);
    const params = buildStripeSessionParams(adapterInput);
    assert.equal(params.metadata?.order_id, "order-1");
    assert.equal(params.metadata?.order_number, "NEX00001");
    assert.equal(params.metadata?.checkout_request_id, "checkout-request-1");
    assert.equal(params.metadata?.checkout_version, "1E");
    assert.equal(params.metadata?.pricing_version, "2026-12-shipping-v4");
    assert.equal("items" in (params.metadata ?? {}), false);
    assert.equal("vehicle" in (params.metadata ?? {}), false);
    assert.equal("products_subtotal" in (params.metadata ?? {}), false);
});
test("Stripe checkout uses pre-collected NexAutoParts shipping address instead of wallet shipping collection", async () => {
    let adapterInput: Parameters<typeof buildStripeSessionParams>[0] | null = null;
    const { dependencies } = baseDependencies({
        payments: {
            async createCheckoutSession(input) {
                adapterInput = input;
                return { sessionId: "cs_test", checkoutUrl: "https://checkout.test" };
            }
        }
    });
    success(await runCheckout(dependencies));
    assert(adapterInput);
    const params = buildStripeSessionParams(adapterInput);
    assert.deepEqual(params.payment_method_types, ["card", "afterpay_clearpay"]);
    assert.equal(params.billing_address_collection, "auto");
    assert.equal(params.shipping_address_collection, undefined);
    assert.deepEqual(params.payment_intent_data?.shipping, {
        name: shippingAddress.recipientName, phone: shippingAddress.phone,
        address: { line1: shippingAddress.line1, line2: "Auckland Central", city: shippingAddress.city,
            state: shippingAddress.region, postal_code: shippingAddress.postcode, country: "NZ" }
    });
    assert.deepEqual(params.automatic_tax, {enabled: false});
    assert.equal(params.invoice_creation?.invoice_data?.footer, "Not registered for GST.");
    assert.match(params.custom_text?.submit?.message ?? "", /support@nexautoparts.co.nz/);
    assert.match(params.custom_text?.submit?.message ?? "", /Rural delivery/);
    assert.equal(params.customer_update, undefined);
    const legacy = buildStripeSessionParams({...adapterInput, pricingVersion: "2026-11-welcome-percent-v2"});
    assert.equal(legacy.payment_intent_data, undefined);
    assert.equal(legacy.automatic_tax, undefined);
    assert.equal(legacy.custom_text, undefined);
    assert.equal(legacy.invoice_creation?.invoice_data?.footer, undefined);
});
test("order number allocation skips existing numbers instead of failing on unique collision", () => {
    const migration = readFileSync("supabase/migrations/20260726_order_number_allocation_collision_skip.sql", "utf8");
    assert.match(migration, /loop/);
    assert.match(migration, /nextval\('nex_order_number_seq'\)/);
    assert.match(migration, /when unique_violation then/);
    assert.match(migration, /continue/);
});
test("order number allocation handles legacy array item snapshots", () => {
    const migration = readFileSync("supabase/migrations/20260726_order_number_snapshot_json_compat.sql", "utf8");
    assert.match(migration, /jsonb_typeof\(items_snapshot\) = 'object'/);
    assert.match(migration, /legacy_items_snapshot/);
    assert.match(migration, /jsonb_build_object\(\s*'order_number'/);
});
test("historical order number backfill only fills missing values in creation order", () => {
    const migration = readFileSync("supabase/migrations/20260726_backfill_order_numbers.sql", "utf8");
    assert.match(migration, /where order_number is null/);
    assert.match(migration, /order by created_at asc, id asc/);
    assert.match(migration, /allocate_nex_order_number\(order_record\.id\)/);
    assert.match(migration, /setval\(\s*'nex_order_number_seq'/);
});

test('Stripe product descriptions exclude inventory internals and empty attributes while retaining useful specifications', async () => {
    let adapterInput: Parameters<typeof buildStripeSessionParams>[0] | null = null;
    const {dependencies} = baseDependencies({payments: {async createCheckoutSession(input) {
        adapterInput = input;
        return {sessionId: 'cs_test', checkoutUrl: 'https://checkout.test'};
    }}});
    success(await runCheckout(dependencies));
    assert(adapterInput);
    const item = adapterInput.items[0];
    assert(item);
    const attributes = {inventory_mode: 'untracked', vehicle_fitment_condition: 'unknown', vehicle: '', vehicle_series: ' ', colour: 'White'};
    const params = buildStripeSessionParams({...adapterInput, items: [{...item, attributes}]});
    assert.equal(params.line_items?.[0]?.price_data?.product_data?.description, `${item.sku} | colour: White`);
    const empty = buildStripeSessionParams({...adapterInput, items: [{...item, attributes: {...attributes, colour: ''}}]});
    assert.equal(empty.line_items?.[0]?.price_data?.product_data?.description, item.sku);
});
