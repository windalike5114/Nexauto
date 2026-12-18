import { createHash } from 'node:crypto';
import type { CheckoutCompletionState } from '@/lib/domain/checkout';
import { purchaseEvent } from '@/src/domain/marketing';
import {defaultAdvertisingEnabled} from '@/src/domain/marketing';
import {verifyProxyOrigin} from '../quota';

export async function requestAdvertisingDefault(request: Request, configuration?: {
    production: boolean; enforce: boolean; secret?: string;
}) {
    const production = configuration?.production ?? (process.env.NODE_ENV === 'production' && process.env.VERCEL_ENV === 'production');
    const enforce = configuration?.enforce ?? process.env.CLOUDFLARE_ORIGIN_ENFORCE === '1';
    const country = request.headers.get('cf-ipcountry');
    const trusted = production && enforce && country === 'NZ' &&
        await verifyProxyOrigin(request, configuration?.secret ?? process.env.CLOUDFLARE_ORIGIN_SECRET, true) === 'allow';
    return defaultAdvertisingEnabled(country, production, trusted);
}

export function confirmedMarketingPurchase(state: CheckoutCompletionState) {
    const session = state.session;
    if (!session) return null;
    return purchaseEvent({
        confirmed: state.paymentConfirmed && session.status === 'complete' && session.payment_status === 'paid',
        live: session.id.startsWith('cs_live_'),
        amount: session.amountTotal ?? null,
        currency: session.currency ?? null,
        key: `purchase_${createHash('sha256').update(session.id).digest('hex')}`,
    });
}
