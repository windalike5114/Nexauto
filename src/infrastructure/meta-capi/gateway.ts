import {z} from 'zod';
import type {CapiGateway} from '../../domain/meta-capi';
import {capiEventSchema} from './schema';

type Settings = {pixelId: string; token: string; version: string; testCode?: string};
const responseSchema = z.object({events_received: z.number().int().nonnegative()});
const errorSchema = z.object({error: z.object({code: z.number().int(), is_transient: z.boolean().optional()})});

export function makeCapiGateway(settings: Settings, transport: typeof fetch = fetch): CapiGateway {
  return {async send(event) {
    const payload = capiEventSchema.parse(event);
    const response = await transport(`https://graph.facebook.com/${settings.version}/${settings.pixelId}/events`, {
      method: 'POST', headers: {'Content-Type': 'application/json', Authorization: `Bearer ${settings.token}`},
      body: JSON.stringify({data: [payload], ...(settings.testCode ? {test_event_code: settings.testCode} : {})}),
      signal: AbortSignal.timeout(6000),
    });
    const body: unknown = await response.json();
    if (response.ok && responseSchema.safeParse(body).data?.events_received === 1) return {ok: true};
    const error = errorSchema.safeParse(body);
    return {ok: false, code: error.success ? `META_${error.data.error.code}` : `HTTP_${response.status}`,
      retryable: response.status === 429 || response.status >= 500 ||
        (error.success && (error.data.error.is_transient === true || [4, 17, 32, 613, 190].includes(error.data.error.code)))};
  }};
}
