import type {SupabaseClient} from '@supabase/supabase-js';
type RepositoryDependencies={database:()=>SupabaseClient};
import type {RecoverableWebhookRepository} from '@/lib/domain/webhooks';
import type {StripeWebhookRecoveryRepository} from '@/lib/domain/webhooks';
import {retryPolicy} from '@/lib/domain/recovery';
import {z} from 'zod';
const retryRowSchema=z.object({status:z.string(),last_attempted_at:z.string().nullable(),attempt_count:z.number().int().nonnegative().nullable()});
const recoverableRowsSchema=z.array(retryRowSchema.extend({
  id:z.string(),stripe_event_id:z.string(),event_type:z.string(),
  status:z.enum(['failed_retryable','processing']),error_summary:z.string().nullable(),
}));


export function createSupabaseWebhookRecoveryRepository(deps:RepositoryDependencies):RecoverableWebhookRepository & StripeWebhookRecoveryRepository{return {listRecoverableWebhookEvents:(input)=>repositoryListRecoverableWebhookEvents(deps,input),
canRetryWebhookEvent:(stripeEventId)=>repositoryCanRetryWebhookEvent(deps,stripeEventId)};}
async function repositoryListRecoverableWebhookEvents(deps:RepositoryDependencies,input:Parameters<(RecoverableWebhookRepository & StripeWebhookRecoveryRepository)['listRecoverableWebhookEvents']>[0]):ReturnType<(RecoverableWebhookRepository & StripeWebhookRecoveryRepository)['listRecoverableWebhookEvents']>{
      const staleBefore = new Date(Date.now() - retryPolicy.processingLeaseMinutes * 60_000).toISOString();
      const { data, error } = await deps.database()
        .from("stripe_webhook_events")
        .select("id,stripe_event_id,event_type,status,attempt_count,last_attempted_at,error_summary")
        .or(`status.eq.failed_retryable,and(status.eq.processing,last_attempted_at.lt.${staleBefore})`)
        .order("last_attempted_at", { ascending: true })
        .limit(input.limit);
      if (error) throw error;
      return recoverableRowsSchema.parse(data ?? []).map((row) => ({
        id: row.id,
        stripeEventId: row.stripe_event_id,
        eventType: row.event_type,
        status: row.status,
        attemptCount: Number(row.attempt_count ?? 0),
        lastAttemptedAt: row.last_attempted_at,
        errorSummary: row.error_summary
      }));
    }

async function repositoryCanRetryWebhookEvent(deps:RepositoryDependencies,stripeEventId:Parameters<(RecoverableWebhookRepository & StripeWebhookRecoveryRepository)['canRetryWebhookEvent']>[0]):ReturnType<(RecoverableWebhookRepository & StripeWebhookRecoveryRepository)['canRetryWebhookEvent']>{
      const { data, error } = await deps.database()
        .from("stripe_webhook_events")
        .select("status,last_attempted_at,attempt_count")
        .eq("stripe_event_id", stripeEventId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return { ok: false, reason: "Webhook event was not found." };
      const row=retryRowSchema.parse(data);
      if (row.status === "failed_retryable") return { ok: true };
      if (row.status === "processing") {
        const lastAttempted = row.last_attempted_at ? new Date(row.last_attempted_at).getTime() : 0;
        if (lastAttempted < Date.now() - retryPolicy.processingLeaseMinutes * 60_000) return { ok: true };
      }
      return { ok: false, reason: `Webhook event status ${row.status} is not retryable.` };
    }
