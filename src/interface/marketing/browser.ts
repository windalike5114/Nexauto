import type { CartItem } from '@/src/domain/storefront';
import type { MarketingEvent, MarketingEventStore } from '@/src/domain/marketing';
import { marketingEventSchema } from './schema';
import {trackSiteEvent} from '../site-analytics';
import {marketingActionEvent, marketingCheckoutEvent} from '../../domain/marketing';
import {sendCapiBrowserEvent} from './capi-browser';
import {advertisingAllowed} from './consent';
export {consentKey} from './consent';

export const marketingEventName = 'nexauto:marketing-event';

export function emitMarketing(event: MarketingEvent) {
    try {
        if (!advertisingAllowed()) return;
        const action = ['AddToCart','InitiateCheckout','ViewContent','FitmentMatched','PageView'].includes(event.name) && !event.event_id
            ? {...event, event_id: `action_${crypto.randomUUID()}`} : event;
        const parsed = marketingEventSchema.safeParse(action);
        if (parsed.success) {
            window.dispatchEvent(new CustomEvent(marketingEventName, { detail: parsed.data }));
            sendCapiBrowserEvent(parsed.data);
        }
    } catch { /* Advertising must never prevent a cart or payment action. */ }
}

export function cartMarketing(name: 'AddToCart' | 'InitiateCheckout', items: CartItem[]) {
    if (!items.length) return;
    trackSiteEvent(name === 'AddToCart' ? 'add_to_cart' : 'checkout_started');
    emitMarketing(marketingActionEvent(name, items));
}

export function checkoutMarketing(items: CartItem[], merchandiseValue: number) {
    if (!items.length) return;
    trackSiteEvent('checkout_started');
    emitMarketing(marketingCheckoutEvent(items, merchandiseValue));
}

export function browserMarketingStore(): MarketingEventStore {
    return {
        claim(id) {
            const key = `nexauto-meta-${id}`;
            if (localStorage.getItem(key)) return false;
            localStorage.setItem(key, 'sent');
            return true;
        },
        release(id) { localStorage.removeItem(`nexauto-meta-${id}`); },
    };
}
