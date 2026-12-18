import type { RefObject } from 'react';
import { z } from 'zod';
import { makeTrackMarketing } from '@/src/application/marketing';
import type { MarketingEvent } from '@/src/domain/marketing';
import { browserMarketingStore, marketingEventName, marketingEventSchema } from '@/src/interface/marketing';

const statusSchema = z.object({ type: z.enum(['meta-frame-mounted', 'meta-ready']) }).strict();

export function connectMarketingFrame(frame: RefObject<HTMLIFrameElement | null>) {
    let ready = false;
    const pending: MarketingEvent[] = [];
    const track = makeTrackMarketing({ send(event) {
        if (!frame.current?.contentWindow) return false;
        frame.current.contentWindow.postMessage({ type: 'meta-event', event }, location.origin);
        return true;
    } }, browserMarketingStore());
    function incoming(event: MessageEvent<unknown>) {
        if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return;
        const parsed = statusSchema.safeParse(event.data);
        if (!parsed.success) return;
        if (parsed.data.type === 'meta-frame-mounted') {
            const candidate = new URL(location.href).searchParams.get('fbclid') ?? '';
            const fbclid = /^[A-Za-z0-9_-]{1,500}$/.test(candidate) ? candidate : undefined;
            frame.current?.contentWindow?.postMessage({ type: 'meta-init', ...(fbclid ? { fbclid } : {}) }, location.origin);
        } else {
            ready = true;
            pending.splice(0).forEach(track);
        }
    }
    function outgoing(event: Event) {
        if (!(event instanceof CustomEvent)) return;
        const data: unknown = event.detail;
        const parsed = marketingEventSchema.safeParse(data);
        if (!parsed.success) return;
        if (ready) track(parsed.data);
        else if (pending.length < 100) pending.push(parsed.data);
    }
    window.addEventListener('message', incoming);
    window.addEventListener(marketingEventName, outgoing);
    return () => {
        ready = false;
        window.removeEventListener('message', incoming);
        window.removeEventListener(marketingEventName, outgoing);
    };
}
