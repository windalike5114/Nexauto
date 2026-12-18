import { z } from 'zod';
import { escapeHtml } from '@/src/interface/email';
export { followupMessage } from './message';
export {renderFollowupLayout} from './layout';

function unsubscribeResponse(message: string, confirm = false, status = 200) {
  return new Response(`<!doctype html><html lang="en-NZ"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
    <title>NexAutoParts email preferences</title><main><h1>Email preferences</h1><p>${escapeHtml(message)}</p>
    ${confirm ? '<form method="post"><button>Unsubscribe</button></form>' : ''}</main></html>`, {
    status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex', 'Content-Security-Policy': "default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" },
  });
}

export function makeUnsubscribeHandler(unsubscribe: (token: string) => Promise<void>) {
  return async (request: Request) => {
    const token = z.uuid().safeParse(new URL(request.url).searchParams.get('token'));
    if (!token.success) return unsubscribeResponse('This unsubscribe link is invalid.', false, 400);
    if (request.method === 'GET') return unsubscribeResponse('Stop receiving NexAutoParts checkout follow-up emails.', true);
    try {
      await unsubscribe(token.data);
      return unsubscribeResponse('You’re unsubscribed from checkout follow-up emails.');
    } catch {
      return unsubscribeResponse('We could not update your preferences. Please try again.', false, 503);
    }
  };
}
