'use client';
import { useEffect, useRef } from 'react';
import type { MarketingEvent } from '@/src/domain/marketing';
import { emitMarketing, makeMarketingMeasurement, marketingEventSchema } from '@/src/interface/marketing';
import { useMarketingConsent } from './context';

export function MarketingEventTracker({ event, measurementKey }: { event: MarketingEvent | null; measurementKey?: string }) {
    const consent = useMarketingConsent();
    const measure = useRef(makeMarketingMeasurement(emitMarketing));
    const serialized = JSON.stringify(event);
    useEffect(() => {
        if (consent !== 'granted' || !serialized) return;
        const data: unknown = JSON.parse(serialized);
        let active = true;
        queueMicrotask(() => {
            if (!active) return;
            const parsed = marketingEventSchema.safeParse(data);
            if (parsed.success) measure.current(parsed.data, measurementKey);
        });
        return () => { active = false; };
    }, [serialized, consent, measurementKey]);
    return null;
}
