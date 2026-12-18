import type {SupabaseClient} from '@supabase/supabase-js';
type RepositoryDependencies={database:()=>SupabaseClient};
import type {StripeWebhookEventRepository, WebhookEventClaim} from '@/lib/domain/webhooks';

import {z} from 'zod';
const WebhookEventClaimSchema:z.ZodType<WebhookEventClaim>=z.object({
"claimStatus":z.union([z.literal("claimed"),z.literal("not_claimed"),z.literal("already_processed"),z.literal("already_processing"),z.literal("terminal")]),
"eventId":z.string(),
"currentStatus":z.string()
});


export function createSupabaseStripeWebhookEventRepository(deps:RepositoryDependencies):StripeWebhookEventRepository{return {claimEvent:(input)=>repositoryClaimEvent(deps,input),
completeEvent:(input)=>repositoryCompleteEvent(deps,input)};}
async function repositoryClaimEvent(deps:RepositoryDependencies,input:Parameters<(StripeWebhookEventRepository)['claimEvent']>[0]):ReturnType<(StripeWebhookEventRepository)['claimEvent']>{
      const supabase = deps.database();
      const { data, error } = await supabase.rpc("claim_stripe_webhook_event", {
        p_stripe_event_id: input.stripeEventId,
        p_event_type: input.eventType,
        p_stripe_session_id: input.stripeSessionId ?? null,
        p_stripe_payment_intent_id: input.stripePaymentIntentId ?? null,
        p_processing_lease: `${input.processingLeaseMinutes} minutes`
      });

      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      return WebhookEventClaimSchema.parse({
        claimStatus: row.claim_status,
        eventId: row.event_id,
        currentStatus: row.current_status
      });
    }

async function repositoryCompleteEvent(deps:RepositoryDependencies,input:Parameters<(StripeWebhookEventRepository)['completeEvent']>[0]):ReturnType<(StripeWebhookEventRepository)['completeEvent']>{
      const supabase = deps.database();
      const { error } = await supabase.rpc("complete_stripe_webhook_event", {
        p_stripe_event_id: input.stripeEventId,
        p_status: input.status,
        p_related_order_id: input.relatedOrderId ?? null,
        p_error_summary: input.errorSummary ?? null,
        p_retryable: input.retryable
      });

      if (error) throw error;
    }
