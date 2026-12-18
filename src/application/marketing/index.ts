import type { MarketingEvent, MarketingEventStore, MarketingGateway } from '@/src/domain/marketing';
import type { Result } from '@/src/domain/result';

export function makeTrackMarketing(gateway: MarketingGateway, store: MarketingEventStore) {
    return (event: MarketingEvent): Result<boolean, { code: 'MARKETING_UNAVAILABLE' }> => {
        let claimed = false;
        try {
            if (event.event_id) {
                claimed = store.claim(event.event_id);
                if (!claimed) return { ok: true, value: false };
            }
            const sent = gateway.send(event);
            if (!sent && claimed && event.event_id) store.release(event.event_id);
            return { ok: true, value: sent };
        } catch {
            if (claimed && event.event_id) {
                try { store.release(event.event_id); } catch { /* Tracking cannot interrupt shopping. */ }
            }
            return { ok: false, error: { code: 'MARKETING_UNAVAILABLE' } };
        }
    };
}
