import type {SupabaseClient} from '@supabase/supabase-js';
type RepositoryDependencies={database:()=>SupabaseClient;stripe:Stripe};
import Stripe from "stripe";
import type {PaymentReconciliationRepository} from '@/lib/domain/reconciliation';
import {z} from 'zod';
const orderSchema=z.object({id:z.string(),status:z.string(),subtotal:z.union([z.string(),z.number()]),
  currency:z.string(),stripe_session_id:z.string().nullable(),stripe_payment_intent_id:z.string().nullable()});
const sessionSchema=z.object({id:z.string(),status:z.string().nullable().optional(),payment_status:z.string().nullable().optional(),
  amount_total:z.number().int().nonnegative().nullable().optional(),currency:z.string().nullable().optional(),
  payment_intent:z.union([z.string(),z.object({id:z.string()})]).nullable().optional()});


export function createPaymentReconciliationRepository(deps:RepositoryDependencies):PaymentReconciliationRepository{return {findOrder:(input)=>repositoryFindOrder(deps,input),
retrieveStripeSession:(stripeSessionId)=>repositoryRetrieveStripeSession(deps,stripeSessionId)};}
async function repositoryFindOrder(deps:RepositoryDependencies,input:Parameters<(PaymentReconciliationRepository)['findOrder']>[0]):ReturnType<(PaymentReconciliationRepository)['findOrder']>{
      let query = deps.database()
        .from("orders")
        .select("id,status,subtotal,currency,stripe_session_id,stripe_payment_intent_id")
        .limit(1);
      if (input.orderId) query = query.eq("id", input.orderId);
      else if (input.stripeSessionId) query = query.eq("stripe_session_id", input.stripeSessionId);
      else return null;

      const { data, error } = await query.maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const row=orderSchema.parse(data);
      return {
        id: row.id,
        status: row.status,
        subtotal: Number(row.subtotal),
        currency: row.currency,
        stripeSessionId: row.stripe_session_id,
        stripePaymentIntentId: row.stripe_payment_intent_id
      };
    }

async function repositoryRetrieveStripeSession(deps:RepositoryDependencies,stripeSessionId:Parameters<(PaymentReconciliationRepository)['retrieveStripeSession']>[0]):ReturnType<(PaymentReconciliationRepository)['retrieveStripeSession']>{
      const session = sessionSchema.parse(await deps.stripe.checkout.sessions.retrieve(stripeSessionId));
      return {
        id: session.id,
        status: session.status ?? null,
        paymentStatus: session.payment_status ?? null,
        amountTotalMinor: session.amount_total ?? null,
        currency: session.currency ?? null,
        paymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null
      };
    }
