export type MarketingEvent = {
    name: 'PageView' | 'ViewContent' | 'AddToCart' | 'InitiateCheckout' | 'Purchase' | 'FitmentMatched';
    content_ids?: string[];
    value?: number;
    currency?: 'NZD';
    page_path?: string;
    event_id?: string;
    content_category?: string;
    match_count?: number;
};

export interface MarketingGateway {
    send(event: MarketingEvent): boolean;
}

export interface MarketingEventStore {
    claim(id: string): boolean;
    release(id: string): void;
}

export type MarketingSettings = { enabled: boolean; pixelId: string; defaultEnabled?: boolean };
export type AdvertisingBasis = 'explicit' | 'nz_default';
export function defaultAdvertisingEnabled(country: string | null, production: boolean, trustedProxy: boolean) {
    return production && trustedProxy && country === 'NZ';
}
export function marketingProviderEnabled(enabled: boolean, topLevel: boolean, pathname: string) {
    return enabled && topLevel && pathname !== '/tracking/meta' && !/^\/(admin|account)(\/|$)/.test(pathname);
}

export function marketingActionEvent(name: 'AddToCart' | 'InitiateCheckout', items: {sku: string; price: number; qty: number}[]): MarketingEvent {
    return {name, content_ids: items.map(item => item.sku),
        value: Math.round(items.reduce((sum, item) => sum + item.price * item.qty, 0) * 100) / 100,
        currency: 'NZD'};
}

export function marketingCheckoutEvent(items: {sku: string}[], merchandiseValue: number): MarketingEvent {
    return {name: 'InitiateCheckout', content_ids: items.map(item => item.sku),
        value: Math.round(merchandiseValue * 100) / 100, currency: 'NZD'};
}

export function publicMarketingPath(path: string): string | null {
    if (/^\/(?:|shop|parts|cart|privacy|about|contact|shipping|returns|warranty|specials|wiper-installation-guides)$/.test(path)) return path;
    if (/^\/(?:wipers|bulbs|oil-filters|brake-pads|products)\/[A-Za-z0-9_-]{1,120}$/.test(path)) return path;
    return null;
}

export function marketingProduct(sku: string, value: number): MarketingEvent | null {
    if (!/^[A-Za-z0-9][A-Za-z0-9 _./-]{0,99}$/.test(sku) || !Number.isFinite(value) || value < 0) return null;
    return { name: 'ViewContent', content_ids: [sku], value, currency: 'NZD' };
}

export function purchaseEvent(input: {
    confirmed: boolean; live: boolean; amount: number | null; currency: string | null; key: string;
}): MarketingEvent | null {
    if (!input.confirmed || !input.live || input.currency !== 'nzd') return null;
    if (input.amount === null || !Number.isSafeInteger(input.amount) || input.amount < 0) return null;
    if (!/^purchase_[a-f0-9]{64}$/.test(input.key)) return null;
    return { name: 'Purchase', value: input.amount / 100, currency: 'NZD', event_id: input.key };
}
