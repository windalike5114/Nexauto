import { z } from 'zod';
import { signInSchema,signUpSchema,passwordResetSchema } from './schemas';
import {authContinuationSchema} from './continuation';

export const authCommandSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('sign-in'), input: signInSchema }),
  z.object({ action: z.literal('sign-up'), input: signUpSchema }),
  z.object({ action: z.literal('reset-password'), input: passwordResetSchema }),
  z.object({action:z.literal('resend-confirmation')}),
  z.object({ action: z.literal('update'), input: z.object({ name: z.string().trim().max(120), password: z.string().min(6).max(1024).optional() }) }),
  z.object({ action: z.literal('sign-out') }),
]).and(z.object({returnTo:authContinuationSchema.optional()}));
export const authReplySchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), value: z.enum(['signed-in','confirmation-required','confirmation-sent','reset-sent','updated','signed-out']) }),
  z.object({ ok: z.literal(false), error: z.object({ code: z.enum(['AUTH_RATE_LIMITED','AUTH_CREDENTIALS','AUTH_UNCONFIRMED','AUTH_EXISTS','AUTH_WEAK_PASSWORD','AUTH_EMAIL','AUTH_EMAIL_DELIVERY','AUTH_UNAVAILABLE','AUTH_VALIDATION']), message: z.string().max(500) }) }),
]);
export type AuthClientError = { code: string; message: string };
