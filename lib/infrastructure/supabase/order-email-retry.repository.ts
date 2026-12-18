import type {SupabaseClient} from '@supabase/supabase-js';
type RepositoryDependencies={database:()=>SupabaseClient};
import type {FinalisedOrder, PendingOrderSnapshotItem} from '@/lib/domain/orders';
import type {OrderEmailRetryRepository} from '@/lib/domain/email';
import {getNextRetryAt, retryPolicy} from '@/lib/domain/recovery';
import { getOrderNumberFromSnapshot } from "@/lib/order-number";

import {z} from 'zod';
const attemptRowSchema=z.object({attempt_count:z.number().int().nonnegative().nullable()}).nullable();
const EmailRetryRowSchema:z.ZodType<EmailRetryRow>=z.object({
"id":z.string(),
"dedupe_key":z.string(),
"order_id":z.string(),
"attempt_count":z.union([z.null(),z.number()])
});
const databaseRowSchema:z.ZodType<null | {
    id: string;
    email: string | null;
    customer_name: string | null;
    subtotal: string | number;
    currency: string;
    status: string;
    shipping_address: Record<string, unknown> | null;
    billing_address: Record<string, unknown> | null;
    items_snapshot: { items?: PendingOrderSnapshotItem[]; vehicle?: FinalisedOrder["vehicle"]; order_number?: string } | null;
  }>=z.union([z.null(),z.object({
"id":z.string(),
"email":z.union([z.null(),z.string()]),
"customer_name":z.union([z.null(),z.string()]),
"subtotal":z.union([z.string(),z.number()]),
"currency":z.string(),
"status":z.string(),
"shipping_address":z.union([z.null(),z.record(z.string(),z.unknown())]),
"billing_address":z.union([z.null(),z.record(z.string(),z.unknown())]),
"items_snapshot":z.union([z.null(),z.object({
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
"order_number":z.union([z.undefined(),z.string()]).optional()
})])
})]);


type EmailRetryRow = {
  id: string;
  dedupe_key: string;
  order_id: string;
  attempt_count: number | null;
};

export function createSupabaseOrderEmailRetryRepository(deps:RepositoryDependencies):OrderEmailRetryRepository{return {claimRetryableOrderConfirmation:(input)=>repositoryClaimRetryableOrderConfirmation(deps,input),
markRetrySent:(input)=>repositoryMarkRetrySent(deps,input),
markRetryFailed:(input)=>repositoryMarkRetryFailed(deps,input)};}
async function repositoryClaimRetryableOrderConfirmation(deps:RepositoryDependencies,input:Parameters<(OrderEmailRetryRepository)['claimRetryableOrderConfirmation']>[0]):ReturnType<(OrderEmailRetryRepository)['claimRetryableOrderConfirmation']>{
      const supabase = deps.database();
      let query = supabase
        .from("email_events")
        .select("id,dedupe_key,order_id,attempt_count")
        .eq("type", "order_confirmation")
        .in("status", ["failed", "failed_retryable"])
        .order("updated_at", { ascending: true })
        .limit(1);

      if (input.emailEventId) query = query.eq("id", input.emailEventId);
      if (input.orderId) query = query.eq("order_id", input.orderId);

      const { data, error } = await query.maybeSingle();
      if (error) throw error;
      if (!data?.order_id || !data.dedupe_key) return null;

      const row = EmailRetryRowSchema.parse(data);
      const attemptCount = Number(row.attempt_count ?? 0);
      if (attemptCount >= retryPolicy.maxApplicationAttempts) return null;

      const { data: claimed, error: claimError } = await supabase
        .from("email_events")
        .update({
          status: "sending",
          attempt_count: attemptCount + 1,
          last_attempted_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq("id", row.id)
        .in("status", ["failed", "failed_retryable"])
        .select("id")
        .maybeSingle();
      if (claimError) throw claimError;
      if (!claimed) return null;

      const order = await loadFinalisedOrder(deps,row.order_id);
      if (!order || order.status !== "paid" || !order.email) return null;

      return {
        emailEventId: row.id,
        dedupeKey: row.dedupe_key,
        attemptCount: attemptCount + 1,
        order: toFinalisedOrder(order)
      };
    }

async function repositoryMarkRetrySent(deps:RepositoryDependencies,input:Parameters<(OrderEmailRetryRepository)['markRetrySent']>[0]):ReturnType<(OrderEmailRetryRepository)['markRetrySent']>{
      const { error } = await deps.database()
        .from("email_events")
        .update({
          status: "sent",
          resend_email_id: input.resendEmailId ?? undefined,
          sent_at: new Date().toISOString(),
          error_code: null,
          updated_at: new Date().toISOString()
        })
        .eq("id", input.emailEventId);
      if (error) throw error;
    }

async function repositoryMarkRetryFailed(deps:RepositoryDependencies,input:Parameters<(OrderEmailRetryRepository)['markRetryFailed']>[0]):ReturnType<(OrderEmailRetryRepository)['markRetryFailed']>{
      const { data,error:readError } = await deps.database().from("email_events").select("attempt_count").eq("id", input.emailEventId).maybeSingle();
      if(readError)throw readError;
      const attemptCount = attemptRowSchema.parse(data)?.attempt_count??0;
      const { error } = await deps.database()
        .from("email_events")
        .update({
          status: input.retryable ? "failed_retryable" : "failed",
          error_code: input.errorSummary.slice(0, 500),
          next_retry_at: input.retryable ? getNextRetryAt("email", attemptCount) : null,
          updated_at: new Date().toISOString()
        })
        .eq("id", input.emailEventId);
      if (error) throw error;
    }

async function loadFinalisedOrder(deps:RepositoryDependencies,orderId: string) {
  const { data, error } = await deps.database()
    .from("orders")
    .select("id,email,customer_name,subtotal,currency,status,shipping_address,billing_address,items_snapshot")
    .eq("id", orderId)
    .maybeSingle();
  if (error) throw error;
  return databaseRowSchema.parse(data);
}

function toFinalisedOrder(order: NonNullable<Awaited<ReturnType<typeof loadFinalisedOrder>>>): FinalisedOrder {
  const snapshot = order.items_snapshot ?? {};
  return {
    orderId: order.id,
    orderNumber: snapshot.order_number ?? getOrderNumberFromSnapshot(snapshot) ?? "Order number pending",
    email: order.email,
    customerName: order.customer_name,
    subtotal: Number(order.subtotal),
    total: Number(order.subtotal),
    currency: order.currency,
    items: snapshot.items ?? [],
    vehicle: snapshot.vehicle ?? null,
    shippingAddress: order.shipping_address ?? {},
    billingAddress: order.billing_address ?? {}
  };
}
