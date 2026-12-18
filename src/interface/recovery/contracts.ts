import type {Result} from '../../domain/result';
import type {AuditEvent} from '../../domain/audit';
import type {WebhookApplicationError,RecoverableWebhookEvent,StripeWebhookProcessingResult} from '@/lib/domain/webhooks';
import type {EmailRetryError,EmailRetryOutcome} from '@/lib/domain/email';
import type {PaymentReconciliationResult} from '@/lib/domain/reconciliation';
export interface RecoveryActions {
  authorize(request:Request):Response|null;
  paymentsReady():boolean;
  listWebhooks():Promise<Result<RecoverableWebhookEvent[],WebhookApplicationError>>;
  retryWebhook(input:{stripeEventId:string}):Promise<Result<StripeWebhookProcessingResult,WebhookApplicationError>>;
  retryEmail(input:{orderId?:string}):Promise<Result<EmailRetryOutcome,EmailRetryError>>;
  reconcile(input:{orderId?:string;stripeSessionId?:string}):Promise<Result<PaymentReconciliationResult,{code:'RECONCILIATION_UNAVAILABLE'}>>;
  audit(input:AuditEvent):Promise<void>;
}
