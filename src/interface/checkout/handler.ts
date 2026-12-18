async function readBody(request: Request) {
    const reader = request.body?.getReader();
    if (!reader)
        return { ok: false, status: 400 };
    let size = 0, text = '';
    const decoder = new TextDecoder();
    try {
        while (true) {
            const next = await reader.read();
            if (next.done)
                break;
            size += next.value.byteLength;
            if (size > 65536) {
                await reader.cancel();
                return { ok: false, status: 413 };
            }
            text += decoder.decode(next.value, { stream: true });
        }
        return { ok: true, value: JSON.parse(text + decoder.decode()) };
    }
    catch {
        return { ok: false, status: 400 };
    }
    finally {
        reader.releaseLock();
    }
}
const respond = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
export class CheckoutRequestFailure extends Error {
    constructor(message: string, readonly cookie: string | null,
        readonly diagnostics?: {orderId: string | null; reason: string}) { super(message); }
}
function failure(error: unknown) {
    const code = error instanceof Error ? error.message : '';
    const status = code === 'CHECKOUT_SESSION_REQUIRED' ? 428 : ['CHECKOUT_CONFLICT', 'CHECKOUT_RECOVERY_REQUIRED', 'INVENTORY_UNAVAILABLE', 'INVENTORY_NOT_CONFIGURED','WELCOME_COUPON_UNAVAILABLE'].includes(code) ? 409 : 503;
    const message = code === 'CHECKOUT_CONFLICT' ? 'Checkout details changed. Please review your cart and start a new checkout.' : code === 'CHECKOUT_RECOVERY_REQUIRED' ? 'This checkout needs confirmation. Please contact us before paying again.' : code === 'CHECKOUT_SESSION_REQUIRED' ? 'Please retry checkout after your session has been refreshed.' : 'Checkout could not be started. Please try again.';
    const response = respond({ error: code==='WELCOME_COUPON_UNAVAILABLE'?'Your welcome coupon is already used or reserved in another checkout. Resume that checkout or remove the coupon.':code.startsWith('INVENTORY_') ? 'One or more items are no longer available. Please review your cart.' : message }, status);
    if (error instanceof CheckoutRequestFailure && error.cookie)
        response.headers.append('set-cookie', error.cookie);
    return response;
}
export function makeCheckoutPost<T>(deps: {
    parse: (body: unknown) => T | null;
    start: (payload: T, request: Request) => Promise<{
        url: string;
        setCookie: string | null;
    }>;
    failed?: (category: string, request: Request, error: unknown) => void;
    submitted?: (request: Request) => void;
}) {
    return async (request: Request) => {
        if (request.headers.get('sec-fetch-site') === 'cross-site')
            return respond({ error: 'Cross-site checkout is not allowed.' }, 403);
        const origin = request.headers.get('origin');
        if (origin && origin !== new URL(request.url).origin)
            return respond({ error: 'Cross-site checkout is not allowed.' }, 403);
        if (request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json')
            return respond({ error: 'JSON is required.' }, 415);
        const body = await readBody(request);
        if (!body.ok)
            return respond({ error: 'Checkout request is invalid.' }, body.status);
        const payload = deps.parse(body.value);
        if (payload === null)
            return respond({ error: 'Checkout request is invalid.' }, 400);
        const key = request.headers.get('x-checkout-request-id');
        if (key === null || !/^[a-zA-Z0-9_-]{1,120}$/.test(key))
            return respond({ error: 'Checkout request identifier is invalid.' }, 400);
        deps.submitted?.(request);
        try {
            const result = await deps.start(payload, request);
            const response = respond({ url: result.url });
            if (result.setCookie)
                response.headers.append('set-cookie', result.setCookie);
            return response;
        }
        catch (error) {
            deps.failed?.(error instanceof Error && ['CHECKOUT_CONFLICT', 'CHECKOUT_RECOVERY_REQUIRED', 'CHECKOUT_SESSION_REQUIRED'].includes(error.message) ? error.message : 'CHECKOUT_UNAVAILABLE', request, error);
            return failure(error);
        }
    };
}
