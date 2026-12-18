import type { AuthCommand,AuthError,AuthOutcome } from '../../domain/auth';
import type { Result } from '../../domain/result';
import { isSameOrigin,privateJson,readJsonBody } from '../http';
import { authCommandSchema } from './contracts';
import { authErrorMessage } from './messages';
import type {AuthContinuation} from './continuation';

type Authenticate = (command: AuthCommand,origin: string,returnTo:AuthContinuation) => Promise<Result<AuthOutcome,AuthError>>;
export function makeAuthHandler(authenticate: Authenticate) {
  return async (request: Request) => {
    if (!isSameOrigin(request)) return privateJson({ ok: false, error: { code: 'AUTH_UNAVAILABLE', message: 'Cross-site authentication is not allowed.' } },403);
    if (request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json') return privateJson({ ok: false, error: { code: 'AUTH_VALIDATION', message: 'JSON is required.' } },415);
    const body = await readJsonBody(request);
    if (!body.ok) return privateJson({ ok: false, error: { code: 'AUTH_VALIDATION', message: 'Authentication request is invalid.' } },body.error === 'BODY_TOO_LARGE' ? 413 : 400);
    const parsed = authCommandSchema.safeParse(body.value);
    if (!parsed.success) return privateJson({ ok: false, error: { code: 'AUTH_VALIDATION', message: parsed.error.issues[0]?.message ?? 'Please check the form and try again.' } },400);
    const {returnTo,...command}=parsed.data;
    const result = await authenticate(command,new URL(request.url).origin,returnTo??'/account');
    if (result.ok) return privateJson(result);
    const status = result.error.code === 'AUTH_RATE_LIMITED' ? 429 : result.error.code === 'AUTH_UNAVAILABLE' ? 503 : 400;
    return privateJson({ ok: false, error: { code: result.error.code, message: authErrorMessage(result.error.code) } },status);
  };
}
