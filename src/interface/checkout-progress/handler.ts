import type {CheckoutProgress, CheckoutProgressError, CheckoutProgressSave} from '../../domain/checkout-progress';
import type {Result} from '../../domain/result';
import {isSameOrigin, privateJson, readJsonBody} from '../http';
import {progressInput, progressSchema} from './schema';

type Context = {subject: string | null; cookie: string | null; allowed: boolean};
type Dependencies = {
  identity: (request: Request, write: boolean) => Promise<Context>;
  read: (subject: string) => Promise<Result<CheckoutProgress | null, CheckoutProgressError>>;
  save: (subject: string, input: CheckoutProgressSave) => Promise<Result<CheckoutProgress, CheckoutProgressError>>;
};

function response(result: Result<CheckoutProgress | null, CheckoutProgressError>) {
  if (!result.ok) return privateJson({error: result.error === 'conflict'
    ? 'Checkout was updated in another tab. Refresh to continue.' : 'Your details could not be saved. Please try again.'},
  result.error === 'conflict' ? 409 : 503);
  return privateJson({progress: result.value ? progressSchema.parse(result.value) : null});
}

export function makeCheckoutProgressHandlers(deps: Dependencies) {
  return {
    GET: async (request: Request) => {
      if (!isSameOrigin(request)) return privateJson({error: 'Cross-site checkout is not allowed.'}, 403);
      try {
        const context = await deps.identity(request, false);
        const result = context.subject ? response(await deps.read(context.subject)) : privateJson({progress: null});
        if (context.cookie) result.headers.append('Set-Cookie', context.cookie);
        return result;
      } catch { return privateJson({error: 'Saved checkout details are temporarily unavailable.'}, 503); }
    },
    POST: async (request: Request) => save(request, deps),
  };
}

async function save(request: Request, deps: Dependencies) {
  if (!isSameOrigin(request)) return privateJson({error: 'Cross-site checkout is not allowed.'}, 403);
  if (request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json')
    return privateJson({error: 'JSON is required.'}, 415);
  const body = await readJsonBody(request, 65536);
  if (!body.ok) return privateJson({error: 'Checkout details are invalid.'}, body.error === 'BODY_TOO_LARGE' ? 413 : 400);
  const input = progressInput.safeParse(body.value);
  if (!input.success) return privateJson({error: 'Check your email and delivery details.'}, 400);
  try {
    const context = await deps.identity(request, true);
    if (!context.subject) return privateJson({error: 'Allow essential cookies and refresh checkout to continue.'}, 428);
    if (!context.allowed) return privateJson({error: 'Please wait a moment before trying again.'}, 429);
    return response(await deps.save(context.subject, input.data));
  } catch { return privateJson({error: 'Your details could not be saved. Please try again.'}, 503); }
}
