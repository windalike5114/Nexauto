import type {SupabaseClient} from '@supabase/supabase-js';
import type {OrderEmailDelivery} from '@/lib/domain/email';
type RepositoryDependencies={database:()=>SupabaseClient;delivery:OrderEmailDelivery;alertRecipient:string};
import type {FinalisedOrder} from '@/lib/domain/orders';
import type {OrderEmailService} from '@/lib/domain/webhooks';
import {getNextRetryAt} from '@/lib/domain/recovery';




import {z} from 'zod';
const attemptRowSchema=z.object({attempt_count:z.number().int().nonnegative().nullable()}).nullable();
const databaseRowSchema:z.ZodType<"claimed" | "already_sent" | "already_sending" | "not_claimed">=z.union([z.literal("claimed"),z.literal("already_sent"),z.literal("already_sending"),z.literal("not_claimed")]);
const databaseRowSchema1:z.ZodType<string | null>=z.union([z.null(),z.string()]);


export function createSupabaseOrderEmailService(deps:RepositoryDependencies):OrderEmailService{return {sendOrderConfirmation:(order)=>repositorySendOrderConfirmation(deps,order),
sendNewOrderAlert:(order)=>repositorySendNewOrderAlert(deps,order)};}
async function repositorySendOrderConfirmation(deps:RepositoryDependencies,order:Parameters<(OrderEmailService)['sendOrderConfirmation']>[0]):ReturnType<(OrderEmailService)['sendOrderConfirmation']>{
      if (!order.email) return "skipped";
      const claim = await claimEmail(deps,order);

      if (claim.status !== "claimed") {
        return "skipped";
      }

      try {
        await deps.delivery.confirmation(order,claim.emailEventId);
        return "sent";
      } catch {
        await markEmailFailed(deps,order.orderId);
        return "failed_retryable";
      }
    }

async function repositorySendNewOrderAlert(deps:RepositoryDependencies,order:Parameters<(OrderEmailService)['sendNewOrderAlert']>[0]):ReturnType<(OrderEmailService)['sendNewOrderAlert']>{
      const claim = await claimInternalOrderAlert(deps,order);

      if (claim.status !== "claimed") {
        return "skipped";
      }

      try {
        await deps.delivery.alert(order,claim.emailEventId);
        return "sent";
      } catch {
        await markInternalAlertFailed(deps,order.orderId);
        return "failed_retryable";
      }
    }



async function claimEmail(deps:RepositoryDependencies,order: FinalisedOrder) {
  const supabase = deps.database();
  const { data, error } = await supabase.rpc("claim_email_event", {
    p_dedupe_key: `order_confirmation:${order.orderId}`,
    p_type: "order_confirmation",
    p_recipient: order.email ?? "",
    p_subject: `Order confirmed - #${order.orderNumber}`,
    p_order_id: order.orderId,
    p_customer_id: null,
    p_processing_lease: "10 minutes"
  });

  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return {
    status: databaseRowSchema.parse(row?.claim_status),
    emailEventId: databaseRowSchema1.parse(row?.email_event_id)
  };
}

async function markEmailFailed(deps:RepositoryDependencies,orderId: string) {
  const supabase = deps.database();
  const { data,error:readError } = await supabase
    .from("email_events")
    .select("attempt_count")
    .eq("dedupe_key", `order_confirmation:${orderId}`)
    .maybeSingle();
  if(readError)throw readError;
  const attemptCount = attemptRowSchema.parse(data)?.attempt_count??0;
  const {error}=await supabase
    .from("email_events")
    .update({
      status: "failed_retryable",
      error_code: "Order confirmation email delivery failed",
      last_error_summary: "Order confirmation email delivery failed",
      next_retry_at: getNextRetryAt("email", attemptCount),
      updated_at: new Date().toISOString()
    })
    .eq("dedupe_key", `order_confirmation:${orderId}`);
  if(error)throw error;
}

async function claimInternalOrderAlert(deps:RepositoryDependencies,order: FinalisedOrder) {
  const supabase = deps.database();
  const { data, error } = await supabase.rpc("claim_email_event", {
    p_dedupe_key: `order_internal_notification:${order.orderId}`,
    p_type: "order_internal_notification",
    p_recipient: deps.alertRecipient,
    p_subject: `New paid order - ${order.orderNumber}`,
    p_order_id: order.orderId,
    p_customer_id: null,
    p_processing_lease: "10 minutes"
  });

  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return {
    status: databaseRowSchema.parse(row?.claim_status),
    emailEventId: databaseRowSchema1.parse(row?.email_event_id)
  };
}

async function markInternalAlertFailed(deps:RepositoryDependencies,orderId: string) {
  const supabase = deps.database();
  const { data,error:readError } = await supabase
    .from("email_events")
    .select("attempt_count")
    .eq("dedupe_key", `order_internal_notification:${orderId}`)
    .maybeSingle();
  if(readError)throw readError;
  const attemptCount = attemptRowSchema.parse(data)?.attempt_count??0;
  const {error}=await supabase
    .from("email_events")
    .update({
      status: "failed_retryable",
      error_code: "Internal new order alert email delivery failed",
      last_error_summary: "Internal new order alert email delivery failed",
      next_retry_at: getNextRetryAt("email", attemptCount),
      updated_at: new Date().toISOString()
    })
    .eq("dedupe_key", `order_internal_notification:${orderId}`);
  if(error)throw error;
}
