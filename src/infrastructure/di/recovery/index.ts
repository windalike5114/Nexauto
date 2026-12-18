import {makeRecoveryAccess,makeRecoveryHandlers} from '../../../interface/recovery';
import {listRecoverableWebhookEvents} from '@/lib/application/webhooks';
import {reconcileOrderPayment} from '@/lib/application/reconciliation';
import {retryPolicy} from '@/lib/domain/recovery';
import {createSupabaseWebhookRecoveryRepository,createPaymentReconciliationRepository} from '@/lib/infrastructure/supabase';
import {writeSystemAuditEvent} from '../audit';
import {paymentProvider,retryWebhook} from '../webhooks';
import {retryOrderEmail} from '../email-retry';
import {serviceDatabase} from '../database';

export const assertInternalRecoveryAccess=makeRecoveryAccess(()=>process.env.INTERNAL_RECOVERY_SECRET??process.env.CRON_SECRET);
export const recoveryHandlers=makeRecoveryHandlers({authorize:assertInternalRecoveryAccess,paymentsReady:()=>Boolean(process.env.STRIPE_SECRET_KEY),
  listWebhooks:()=>listRecoverableWebhookEvents({limit:retryPolicy.batchLimit},{repository:createSupabaseWebhookRecoveryRepository({database:serviceDatabase})}),
  retryWebhook,retryEmail:retryOrderEmail,audit:writeSystemAuditEvent,
  reconcile:input=>reconcileOrderPayment(input,{repository:createPaymentReconciliationRepository({database:serviceDatabase,stripe:paymentProvider()})}),
});
