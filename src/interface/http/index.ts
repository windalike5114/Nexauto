import { z } from 'zod';
import type { Result } from '../../domain/result';
export {withRequestDeadline} from './deadline';

export function privateJson(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
}

export function isSameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  return request.headers.get('sec-fetch-site') !== 'cross-site' && (!origin || origin === new URL(request.url).origin);
}

export async function readTextBody(request: Request, maximum = 16384): Promise<Result<string, 'INVALID_BODY' | 'BODY_TOO_LARGE'>> {
  const reader = request.body?.getReader();
  if (!reader) return { ok: false, error: 'INVALID_BODY' };
  let size = 0, text = '';
  const decoder = new TextDecoder('utf-8', { fatal: true });
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > maximum) { await reader.cancel(); return { ok: false, error: 'BODY_TOO_LARGE' }; }
      text += decoder.decode(chunk.value, { stream: true });
    }
    return { ok: true, value: text + decoder.decode() };
  } catch { return { ok: false, error: 'INVALID_BODY' }; }
  finally { reader.releaseLock(); }
}
export async function readJsonBody(request:Request,maximum=16384):Promise<Result<unknown,'INVALID_BODY'|'BODY_TOO_LARGE'>>{
  const body=await readTextBody(request,maximum);
  if(!body.ok)return body;
  try{return {ok:true,value:JSON.parse(body.value)};}catch{return {ok:false,error:'INVALID_BODY'};}
}

const errorMessage = z.object({ error: z.union([z.string(),z.object({ message: z.string() })]) });
export function responseError(value: unknown, fallback: string) {
  const parsed = errorMessage.safeParse(value);
  return parsed.success ? typeof parsed.data.error === 'string' ? parsed.data.error : parsed.data.error.message : fallback;
}
