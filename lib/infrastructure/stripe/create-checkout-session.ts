import Stripe from "stripe";
import type {CheckoutPaymentAdapter, StripeCheckoutSessionAdapterInput, TrustedCheckoutItem} from "@/lib/domain/checkout";
import {CHECKOUT_CONTRACT_VERSION, PRICING_VERSION} from "@/lib/domain/checkout";
import {usesSeparateDiscount,createCheckoutDiscountCoupon} from './checkout-discount';

export function createStripeCheckoutSessionAdapter(stripe: Stripe): CheckoutPaymentAdapter {
  return {
    async createCheckoutSession(input) {
      const stripeCustomerId = input.customerEmail ? await createCheckoutCustomer(stripe, input) : undefined;
      const checkoutDiscountCouponId=await createCheckoutDiscountCoupon(stripe,input);
      const session = await stripe.checkout.sessions.create(buildStripeSessionParams({ ...input, stripeCustomerId,checkoutDiscountCouponId }), {
        idempotencyKey: input.orderId
      });

      if (!session.url) throw new Error("Stripe checkout session URL is missing.");

      return {
        sessionId: session.id,
        checkoutUrl: session.url
      };
    }
  };
}

export function buildStripeSessionParams(input: StripeCheckoutSessionAdapterInput): Stripe.Checkout.SessionCreateParams {
  const invoiceMetadata: Stripe.MetadataParam = {
    order_id: input.orderId,
    checkout_request_id: input.checkoutRequestId,
    checkout_version: CHECKOUT_CONTRACT_VERSION,
    pricing_version: input.pricingVersion ?? "2026-07-v1"
  };
  if (input.orderNumber) invoiceMetadata.order_number = input.orderNumber;

  return {
    mode: "payment",
    expires_at: input.expiresAt,
    locale: "en",
    payment_method_types: ["card", "afterpay_clearpay"],
    automatic_tax: isCurrentCheckout(input) ? { enabled: false } : undefined,
    payment_intent_data: buildPaymentIntentData(input),
    adaptive_pricing: {
      enabled: false
    },
    invoice_creation: {
      enabled: true,
      invoice_data: {
        metadata: invoiceMetadata,
        footer: isCurrentCheckout(input) ? "Not registered for GST." : undefined,
        description: input.orderNumber ? `NexAutoParts order ${input.orderNumber}` : `NexAutoParts pending order ${input.orderId}`
      }
    },
    custom_text: isCurrentCheckout(input) ? { submit: { message: buildCheckoutSupportText(input.siteUrl) } } : undefined,
    ...(input.checkoutDiscountCouponId?{discounts:[{coupon:input.checkoutDiscountCouponId}]}:{}),
    customer: input.stripeCustomerId,
    customer_email: input.stripeCustomerId ? undefined : input.customerEmail ?? undefined,
    customer_creation: input.stripeCustomerId ? undefined : "if_required",
    billing_address_collection: "auto",
    shipping_options: buildStripeShippingOptions(input),
    line_items: buildStripeLineItems(input),
    metadata: buildStripeMetadata(input),
    success_url: `${input.siteUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${input.siteUrl}/checkout/cancel`
  };
}

function buildPaymentIntentData(input: StripeCheckoutSessionAdapterInput) {
  const shipping = isCurrentCheckout(input) ? buildStripeShipping(input.shippingAddress) : undefined;
  if (input.recordPaymentOrderId) return {shipping, metadata: {order_id: input.orderId}};
  return shipping ? {shipping} : undefined;
}

async function createCheckoutCustomer(stripe: Stripe, input: StripeCheckoutSessionAdapterInput) {
  const billing = input.billingAddress ?? input.shippingAddress;
  const address = toStripeAddress(billing, isCurrentCheckout(input));
  const customer = await stripe.customers.create(
    {
      email: input.customerEmail ?? undefined,
      name: billing.recipientName,
      phone: billing.phone,
      address,
      shipping: buildStripeShipping(input.shippingAddress, isCurrentCheckout(input)),
      preferred_locales: ["en"],
      metadata: {
        order_id: input.orderId,
        source: "nexauto_checkout"
      }
    },
    {
      idempotencyKey: `customer:${input.orderId}`
    }
  );

  return customer.id;
}

function buildStripeShipping(address: StripeCheckoutSessionAdapterInput["shippingAddress"], includeSuburb = true): Stripe.Checkout.SessionCreateParams.PaymentIntentData.Shipping {
  return { name: address.recipientName, phone: address.phone, address: toStripeAddress(address, includeSuburb) };
}

function toStripeAddress(address: StripeCheckoutSessionAdapterInput["shippingAddress"], includeSuburb: boolean): Stripe.ShippingAddressParam {
  return {
    line1: address.line1,
    line2: includeSuburb ? [address.line2, address.suburb].filter(Boolean).join(", ") || undefined : address.line2 || undefined,
    city: address.city,
    state: address.region || (!includeSuburb ? address.suburb : undefined) || undefined,
    postal_code: address.postcode,
    country: "NZ"
  };
}

function buildStripeMetadata(input: StripeCheckoutSessionAdapterInput): Stripe.MetadataParam {
  const metadata: Stripe.MetadataParam = {
    order_id: input.orderId,
    checkout_request_id: input.checkoutRequestId,
    checkout_version: CHECKOUT_CONTRACT_VERSION,
    pricing_version: input.pricingVersion ?? "2026-07-v1",
    reward_requested: input.pricing.welcomeRewardMinor > 0 ? "true" : "false",
    source: "nexauto"
  };
  if (input.orderNumber) metadata.order_number = input.orderNumber;
  return metadata;
}

export function getStripeLineAmountTotal(items: TrustedCheckoutItem[]) {
  return items.reduce((sum, item) => sum + Math.round((item.checkoutLineTotal ?? item.price) * 100) * (item.checkoutQuantity ?? item.cartItem.qty), 0);
}

function buildStripeShippingOptions(input:StripeCheckoutSessionAdapterInput):NonNullable<Stripe.Checkout.SessionCreateParams['shipping_options']>{
return [
      {
        shipping_rate_data: {
          type: "fixed_amount",
          fixed_amount: {
            amount: input.pricing.shippingMinor,
            currency: "nzd"
          },
          display_name: input.pricing.shippingMinor === 0 ? "Free NZ shipping · including rural" : "Standard NZ shipping",
          delivery_estimate: {
            minimum: { unit: "business_day", value: 1 },
            maximum: { unit: "business_day", value: 4 }
          }
        }
      }
    ];
}

function buildStripeLineItems(input:StripeCheckoutSessionAdapterInput):NonNullable<Stripe.Checkout.SessionCreateParams['line_items']>{
return input.items.map((item,index) => ({
      quantity: usesSeparateDiscount(input) ? item.cartItem.qty : item.checkoutQuantity ?? item.cartItem.qty,
      price_data: {
        currency: "nzd",
        unit_amount: usesSeparateDiscount(input) ? referenceAmount(input,index) : Math.round((item.checkoutLineTotal ?? item.price) * 100),
        product_data: {
          name: item.name,
          description: lineDescription(input,item,index),
          metadata: {
            product_id: item.productId,
            variant_id: item.id,
            sku: item.sku
          }
        }
      }
    }));
}


function buildCheckoutSupportText(siteUrl: string) {
  return `Support: support@nexautoparts.co.nz. [Shipping](${siteUrl}/shipping) · [Returns](${siteUrl}/returns) · [Terms](${siteUrl}/terms) · [Privacy](${siteUrl}/privacy). Rural delivery may take an additional 1–3 business days.`;
}

function isCurrentCheckout(input: StripeCheckoutSessionAdapterInput) {
  return input.pricingVersion === PRICING_VERSION || input.pricingVersion === "2026-11-non-gst-v3";
}
function referenceAmount(input:StripeCheckoutSessionAdapterInput,index:number) {
  const line=input.pricing.lines[index];
  if(!line||(input.pricing.discountTotalMinor>0&&!input.checkoutDiscountCouponId))throw new Error('Checkout discount is missing.');
  return line.unitAmountMinor;
}
function lineDescription(input:StripeCheckoutSessionAdapterInput,item:TrustedCheckoutItem,index:number) {
  const hidden=new Set(['campaign_discount','black_friday_discount','vehicle_selection','vehicle_fitment_status',
    'vehicle_fitment_condition','vehicle_fitment_application_id','vehicle_application_id','supplier_ref','supplier_part_number','inventory_mode']);
  if(usesSeparateDiscount(input))for(const key of ['welcome_reward_discount','coupon_discount'])hidden.add(key);
  const attributes=Object.entries(item.attributes).filter(([key,value])=>!hidden.has(key)&&String(value).trim().length>0)
    .map(([key,value])=>`${key}: ${value}`).join(', ');
  const saving=usesSeparateDiscount(input)?input.pricing.lines[index]?.discountMinor:0;
  return [item.sku,attributes,saving?`Saving: NZ$${(saving/100).toFixed(2)}`:''].filter(Boolean).join(' | ');
}
