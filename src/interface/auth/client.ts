import type { AuthOutcome } from '../../domain/auth';
import type { Result } from '../../domain/result';
import { authReplySchema,type AuthClientError } from './contracts';
import {withRequestDeadline} from '../http';

export async function requestAuthentication(command: unknown,transport: typeof fetch = fetch): Promise<Result<AuthOutcome,AuthClientError>> {
  try {
    return await withRequestDeadline(async signal => {
    const response = await transport('/api/auth', { method: 'POST', credentials: 'same-origin', cache: 'no-store',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(command),signal });
    const parsed = authReplySchema.safeParse(await response.json());
    if (parsed.success && (response.ok || !parsed.data.ok)) return parsed.data;
    return { ok: false,error: { code:'AUTH_UNAVAILABLE',message:'We could not complete that request. Please try again.' } };
    },15000);
  } catch { /* A provider or network failure must not expose its internal message. */ }
  return { ok: false, error: { code: 'AUTH_UNAVAILABLE', message: 'We could not confirm the request completed. If you requested an email, check your inbox before trying again.' } };
}

export function publishAuthChange() {
  try { window.localStorage.setItem('nexauto:auth-changed',String(Date.now())); } catch { /* Focus refresh still works with storage disabled. */ }
  window.dispatchEvent(new Event('nexauto:auth-changed'));
}

export function publishRegistration(isSignedIn: boolean) {
  try { window.sessionStorage.setItem('nexauto-welcome-registration-success','true'); } catch { /* Registration remains successful without browser storage. */ }
  window.dispatchEvent(new CustomEvent('nexauto:analytics',{detail:{event:'registration_completed'}}));
  if (isSignedIn) window.dispatchEvent(new CustomEvent('nexauto:welcome-reward-ready'));
}
