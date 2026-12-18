'use client';
import { useEffect } from 'react';
import {publicMarketingPath, type MarketingSettings} from '@/src/domain/marketing';
import { frameMessageSchema, isMarketingHost, initializeMetaPixel, sendMetaPixel, replaceMarketingFrameUrl } from '@/src/interface/marketing';

export function MarketingFrame({ settings }: { settings: MarketingSettings }) {
    useEffect(() => {
        if (!settings.enabled || !isMarketingHost(location.hostname) || parent === window) return;
        let initialized = false;
        function receive(event: MessageEvent<unknown>) {
            if (event.source !== parent || event.origin !== location.origin) return;
            const parsed = frameMessageSchema.safeParse(event.data);
            if (!parsed.success) return;
            if (parsed.data.type === 'meta-init' && !initialized) {
                const url = new URL('/tracking/meta', location.origin);
                if (parsed.data.fbclid) url.searchParams.set('fbclid', parsed.data.fbclid);
                replaceMarketingFrameUrl(url);
                initializeMetaPixel(settings.pixelId);
                initialized = true;
                parent.postMessage({ type: 'meta-ready' }, location.origin);
            }
            if (parsed.data.type === 'meta-event' && initialized) {
                const path = parsed.data.event.page_path ?? publicMarketingPath(parent.location.pathname);
                if (path) replaceMarketingFrameUrl(path);
                sendMetaPixel(parsed.data.event);
            }
        }
        window.addEventListener('message', receive);
        parent.postMessage({ type: 'meta-frame-mounted' }, location.origin);
        return () => window.removeEventListener('message', receive);
    }, [settings.enabled, settings.pixelId]);
    return null;
}
