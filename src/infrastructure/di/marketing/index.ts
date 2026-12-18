import type { MarketingSettings } from '@/src/domain/marketing';
import {headers} from 'next/headers';
import {requestAdvertisingDefault} from '../../marketing';
export { confirmedMarketingPurchase } from '@/src/infrastructure/marketing';

export function marketingSettings(): MarketingSettings {
    const pixelId = process.env.META_PIXEL_ID ?? '1615532242770350';
    return {
        pixelId,
        enabled: process.env.NODE_ENV === 'production' && process.env.META_PIXEL_ENABLED !== 'false' && /^\d{10,20}$/.test(pixelId),
    };
}

export async function requestMarketingSettings(): Promise<MarketingSettings> {
    const request = new Request('https://nexautoparts.co.nz', {headers: await headers()});
    return {...marketingSettings(), defaultEnabled: await requestAdvertisingDefault(request)};
}
