import type {SupabaseClient} from '@supabase/supabase-js';
import type {InventoryPaymentRepository} from '@/src/domain/inventory';
type RepositoryDependencies={database:()=>SupabaseClient;inventory:InventoryPaymentRepository};
import type {FinalisableOrder, PendingOrderSnapshot} from '@/lib/domain/orders';
import type {OrderFinalisationRepository} from '@/lib/domain/webhooks';
import { isLooseUuid } from "@/lib/domain/shared";

import {WebhookApplicationError} from '@/lib/domain/webhooks';

import {z} from 'zod';
const OrderRowSchema:z.ZodType<OrderRow>=z.object({
"inventory_state":z.union([z.undefined(),z.null(),z.literal("reserved"),z.literal("committed"),z.literal("released"),z.literal("review")]).optional(),
"id":z.string(),
"email":z.union([z.null(),z.string()]),
"customer_name":z.union([z.null(),z.string()]),
"subtotal":z.union([z.string(),z.number()]),
"currency":z.string(),
"status":z.string(),
"stripe_session_id":z.union([z.null(),z.string()]),
"stripe_payment_intent_id":z.union([z.null(),z.string()]),
"shipping_address":z.union([z.null(),z.record(z.string(),z.unknown())]),
"items_snapshot":z.unknown()
});
const databaseRowSchema:z.ZodType<Record<string, unknown>>=z.record(z.string(),z.unknown());
const PendingOrderSnapshotSchema:z.ZodType<PendingOrderSnapshot>=z.object({
"checkout_version":z.union([z.undefined(),z.string()]).optional(),
"pricing_version":z.union([z.undefined(),z.string()]).optional(),
"checkout_request_id":z.union([z.undefined(),z.string()]).optional(),
"order_number":z.union([z.undefined(),z.string()]).optional(),
"items":z.union([z.undefined(),z.array(z.object({
"product_id":z.string(),
"variant_id":z.string(),
"sku":z.string(),
"product_name":z.string(),
"attributes":z.record(z.string(),z.union([z.string(),z.number()])),
"qty":z.number(),
"unit_price":z.number(),
"line_subtotal":z.union([z.undefined(),z.number()]).optional(),
"line_discount":z.union([z.undefined(),z.number()]).optional(),
"line_total":z.number(),
"bundle_discount":z.union([z.undefined(),z.number()]).optional(),
"source_line_key":z.union([z.undefined(),z.string()]).optional(),
"vehicle_application_id":z.union([z.undefined(),z.null(),z.string()]).optional(),
"vehicle_fitment_application_id":z.union([z.undefined(),z.null(),z.string()]).optional(),
"vehicle_catalog_application_id":z.union([z.undefined(),z.null(),z.string()]).optional(),
"wiper_set_id":z.union([z.undefined(),z.null(),z.string()]).optional(),
"vehicle_snapshot":z.union([z.undefined(),z.record(z.string(),z.unknown())]).optional(),
"product_snapshot":z.union([z.undefined(),z.record(z.string(),z.unknown())]).optional()
}))]).optional(),
"vehicle":z.union([z.undefined(),z.null(),z.object({
"a":z.union([z.undefined(),z.null(),z.string(),z.number()]).optional(),
"k":z.union([z.undefined(),z.null(),z.string(),z.number()]).optional(),
"make":z.union([z.undefined(),z.null(),z.string(),z.number()]).optional(),
"model":z.union([z.undefined(),z.null(),z.string(),z.number()]).optional(),
"year":z.union([z.undefined(),z.null(),z.string(),z.number()]).optional(),
"series":z.union([z.undefined(),z.null(),z.string(),z.number()]).optional(),
"body":z.union([z.undefined(),z.null(),z.string(),z.number()]).optional()
})]).optional(),
"pricing":z.union([z.undefined(),z.object({
"finalSubtotal":z.union([z.undefined(),z.number()]).optional(),
"couponCode":z.union([z.undefined(),z.null(),z.string()]).optional()
}).catchall(z.unknown())]).optional(),
"reward_state":z.union([z.undefined(),z.null(),z.record(z.string(),z.unknown())]).optional(),
"stripe":z.union([z.undefined(),z.record(z.string(),z.unknown())]).optional()
}).catchall(z.unknown());


type OrderRow = {
  inventory_state?: FinalisableOrder['inventoryState'];
  id: string;
  email: string | null;
  customer_name: string | null;
  subtotal: string | number;
  currency: string;
  status: string;
  stripe_session_id: string | null;
  stripe_payment_intent_id: string | null;
  shipping_address: Record<string, unknown> | null;
  items_snapshot: unknown;
};

export function createSupabaseOrderFinalisationRepository(deps:RepositoryDependencies):OrderFinalisationRepository{return {findOrderByStripeIdentifiers:(input)=>repositoryFindOrderByStripeIdentifiers(deps,input),
finalisePaidOrder:(input)=>repositoryFinalisePaidOrder(deps,input),
markCheckoutExpired:(input)=>repositoryMarkCheckoutExpired(deps,input),
markPaymentFailed:(input)=>repositoryMarkPaymentFailed(deps,input)};}
async function repositoryFindOrderByStripeIdentifiers(deps:RepositoryDependencies,input:Parameters<(OrderFinalisationRepository)['findOrderByStripeIdentifiers']>[0]):ReturnType<(OrderFinalisationRepository)['findOrderByStripeIdentifiers']>{
      const supabase = deps.database();
      const selectors: Array<["id" | "stripe_session_id" | "stripe_payment_intent_id", string]> = [];
      if (input.orderId && isLooseUuid(input.orderId)) selectors.push(["id", input.orderId]);
      if (input.stripeSessionId) selectors.push(["stripe_session_id", input.stripeSessionId]);
      if (input.stripePaymentIntentId) selectors.push(["stripe_payment_intent_id", input.stripePaymentIntentId]);

      for (const [column, value] of selectors) {
        const { data, error } = await supabase
          .from("orders")
          .select("id,email,customer_name,subtotal,currency,status,stripe_session_id,stripe_payment_intent_id,shipping_address,items_snapshot,inventory_state")
          .eq(column, value)
          .maybeSingle();
        if (error) throw error;
        if (data) return mapOrder(OrderRowSchema.parse(data));
      }

      return null;
    }

async function repositoryFinalisePaidOrder(deps:RepositoryDependencies,input:Parameters<(OrderFinalisationRepository)['finalisePaidOrder']>[0]):ReturnType<(OrderFinalisationRepository)['finalisePaidOrder']>{
      const items = input.order.itemsSnapshot.items ?? [];
      const session = input.session;
      const shippingAddress = getFulfilmentShippingAddress(input.order.shippingAddress, session.shipping_details?.address);
      const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;
      let result;
      try{result = await deps.inventory.finalise({
        orderId: input.order.id, sessionId: session.id, intentId: paymentIntentId,
        currency: session.currency ?? null, amountMinor: session.amount_total ?? null,
        patch: {
          email: session.customer_details?.email ?? session.customer_email ?? input.order.email,
          customer_name: session.customer_details?.name ?? input.order.customerName,
          shipping_address: shippingAddress, billing_address: getFulfilmentBillingAddress(input.order.itemsSnapshot.billing_address,session.customer_details?.address),
          stripe: { session_id: session.id, payment_intent_id: paymentIntentId,
            invoice_id: input.invoice?.id ?? null, invoice_url: input.invoice?.hostedInvoiceUrl ?? null,
            amount_subtotal: session.amount_subtotal == null ? null : session.amount_subtotal / 100,
            amount_total: session.amount_total == null ? null : session.amount_total / 100,
            payment_status: session.payment_status }
        }
      });}catch(error){
        const terminal = error instanceof Error && error.message.startsWith("CHECKOUT_");
        throw new WebhookApplicationError("ORDER_FINALISATION_ERROR", terminal ? "Payment cannot finalise this order state." : "Order finalisation unavailable.", !terminal, { orderId: input.order.id });
      }
      return {
        inventoryReview:result.inventory_state==='review',
        orderId: input.order.id,
        orderNumber:result.order_number??'',
        email: session.customer_details?.email ?? session.customer_email ?? input.order.email,
        customerName: session.customer_details?.name ?? input.order.customerName,
        subtotal: items.reduce((sum, item) => sum + Number(item.line_total), 0),
        total: session.amount_total ? session.amount_total / 100 : input.order.subtotal,
        currency: session.currency ?? input.order.currency,
        items,
        vehicle: input.order.itemsSnapshot.vehicle,
        shippingAddress,
          billingAddress: getFulfilmentBillingAddress(input.order.itemsSnapshot.billing_address,session.customer_details?.address)
      };
    }

async function repositoryMarkCheckoutExpired(deps:RepositoryDependencies,input:Parameters<(OrderFinalisationRepository)['markCheckoutExpired']>[0]):ReturnType<(OrderFinalisationRepository)['markCheckoutExpired']>{
      const order = await repositoryFindOrderByStripeIdentifiers(deps,{ orderId: input.orderId, stripeSessionId: input.stripeSessionId });
      if (!order || order.status !== "pending") return;
      await deps.inventory.close({orderId:order.id,sessionId:input.stripeSessionId,intentId:null,reason:'expired'});
    }

async function repositoryMarkPaymentFailed(deps:RepositoryDependencies,input:Parameters<(OrderFinalisationRepository)['markPaymentFailed']>[0]):ReturnType<(OrderFinalisationRepository)['markPaymentFailed']>{
      const order = await repositoryFindOrderByStripeIdentifiers(deps,input);
      if (!order || order.status !== "pending") return;
      if(!input.stripeSessionId&&(!order.stripePaymentIntentId||order.stripePaymentIntentId!==input.stripePaymentIntentId))return;
      await deps.inventory.close({orderId:order.id,sessionId:input.stripeSessionId??null,intentId:input.stripePaymentIntentId??null,reason:'failed'});
    }

function mapOrder(row: OrderRow): FinalisableOrder {
  return {
    inventoryState:row.inventory_state??null,
    id: row.id,
    email: row.email,
    customerName: row.customer_name,
    subtotal: Number(row.subtotal),
    currency: row.currency,
    status: row.status,
    stripeSessionId: row.stripe_session_id,
    stripePaymentIntentId: row.stripe_payment_intent_id,
    shippingAddress: row.shipping_address ?? {},
    itemsSnapshot: normalizeSnapshot(row.items_snapshot)
  };
}

function getFulfilmentShippingAddress(preCollected: Record<string, unknown> | null | undefined, stripeAddress: Record<string, unknown> | null | undefined) {
  if (preCollected && Object.keys(preCollected).length > 0) return preCollected;
  return stripeAddress ?? {};
}
function getFulfilmentBillingAddress(preCollected:unknown,stripeAddress:Record<string,unknown>|null|undefined){
  if(stripeAddress)return stripeAddress;
  const parsed=databaseRowSchema.safeParse(preCollected);
  return parsed.success?parsed.data:{};
}

function normalizeSnapshot(value: unknown): PendingOrderSnapshot {
  if (!value || typeof value !== "object") return {};
  return PendingOrderSnapshotSchema.parse(value);
}
