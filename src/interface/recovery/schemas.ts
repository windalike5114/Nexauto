import {z} from 'zod';
import {retryPolicy} from '@/lib/domain/recovery';
const eventId=z.string().regex(/^evt_[A-Za-z0-9_]{1,240}$/);
export const webhookRetrySchema=z.object({stripeEventId:eventId.optional(),stripeEventIds:z.array(eventId).min(1).max(retryPolicy.batchLimit).optional()}).strict()
  .refine(body=>Boolean(body.stripeEventId)!==Boolean(body.stripeEventIds),'Provide one event ID or one event list.');
export const emailRetrySchema=z.object({orderId:z.string().uuid().optional(),orderIds:z.array(z.string().uuid()).min(1).max(retryPolicy.batchLimit).optional()}).strict()
  .refine(body=>!(body.orderId&&body.orderIds),'Provide one order ID or one order list.');
export const reconciliationSchema=z.object({orderId:z.string().uuid().optional(),stripeSessionId:z.string().regex(/^cs_(?:live|test)_[A-Za-z0-9]{1,240}$/).optional()}).strict()
  .refine(body=>Boolean(body.orderId||body.stripeSessionId),'An order or session ID is required.');
