import { z } from 'zod';
const query = z.object({ test: z.enum(['1']).optional() }).strict();
const result = z.enum(['storage-alert', 'already-recorded', 'healthy', 'test-sent', 'alert-sent']);
const respond = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
export function makeOpsGet(deps: { authorize: (header: string | null) => number; run: (test: boolean) => Promise<string> }) {
  return async (request: Request) => {
    const status = deps.authorize(request.headers.get('authorization'));
    if (status !== 200) return respond({ error: status === 503 ? 'Monitor unavailable.' : 'Unauthorized.' }, status);
    const parsed = query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success) return respond({ error: 'Invalid monitor request.' }, 400);
    try { return respond({ status: result.parse(await deps.run(parsed.data.test === '1')) }); }
    catch { return respond({ error: 'Monitor did not complete.' }, 503); }
  };
}
