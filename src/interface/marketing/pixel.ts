import type { MarketingEvent } from '@/src/domain/marketing';

type PixelFunction = ((...args: unknown[]) => void) & {
    queue: unknown[][];
    callMethod?: (...args: unknown[]) => void;
    push?: (...args: unknown[]) => void;
    loaded: boolean;
    version: string;
};

declare global {
    interface Window { fbq?: PixelFunction; _fbq?: PixelFunction }
}

export function initializeMetaPixel(pixelId: string) {
    if (window.fbq) return;
    const pixel: PixelFunction = Object.assign((...args: unknown[]) => {
        if (pixel.callMethod) pixel.callMethod(...args);
        else pixel.queue.push(args);
    }, { queue: new Array<unknown[]>(), loaded: true, version: '2.0' });
    pixel.push = pixel;
    window.fbq = pixel;
    window._fbq = pixel;
    pixel('set', 'autoConfig', false, pixelId);
    pixel('init', pixelId);
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(script);
}

export function sendMetaPixel(event: MarketingEvent) {
    const { name, event_id, ...parameters } = event;
    window.fbq?.(name === 'FitmentMatched' ? 'trackCustom' : 'track', name, parameters, event_id ? { eventID: event_id } : undefined);
}
