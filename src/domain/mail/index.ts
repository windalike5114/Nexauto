export type EmailType='contact_internal'|'contact_confirmation'|'order_confirmation'|'order_internal_notification'|
  'payment_confirmation'|'payment_failed'|'shipping_confirmation'|'pickup_ready'|'cancellation_confirmation'|
  'refund_confirmation'|'return_confirmation'|'warranty_confirmation'|'verification'|'password_reset'|'password_changed'|'operational_alert'|'checkout_followup';
export type SendEmailInput={type:EmailType;to:string|string[];from:string;subject:string;html:string;text:string;
  replyTo?:string;orderId?:string;customerId?:string;emailEventId?:string|null;idempotencyKey?:string};
export type EmailEvent={type:EmailType;recipient:string;subject:string;status:string;orderId?:string;customerId?:string};
export type EmailEventPatch={status?:string;resendEmailId?:string|null;errorCode?:string|null;sentAt?:string};
export interface EmailTransport {send(input:SendEmailInput):Promise<{id:string}>}
export interface EmailEventRepository {
  create(input:EmailEvent):Promise<string>;
  update(id:string,patch:EmailEventPatch):Promise<void>;
  updateByProviderId(id:string,patch:EmailEventPatch):Promise<void>;
}
export type MailError={code:'MAIL_UNAVAILABLE'|'MAIL_DELIVERY_FAILED'|'MAIL_EVENT_FAILED'};
