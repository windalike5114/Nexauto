'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import {marketingProviderEnabled, type MarketingSettings} from '@/src/domain/marketing';
import { MarketingContext } from './context';
import { MarketingPreferences } from './preferences';
import { connectMarketingFrame } from './transport';
import { useMarketingChoice } from './use-choice';
import {usePageViewMeasurement} from './page-view';

export function MarketingProvider({ settings, children }: { settings: MarketingSettings; children: React.ReactNode }) {
    const pathname = usePathname();
    const frame = useRef<HTMLIFrameElement>(null);
    const [topLevel, setTopLevel] = useState(false);
    useEffect(() => {setTopLevel(window.parent === window);}, []);
    const enabled = marketingProviderEnabled(settings.enabled, topLevel, pathname);
    const choice = useMarketingChoice(enabled, settings.defaultEnabled === true);
    const consent = choice.consent;
    useEffect(() => {
        if (consent !== 'granted' || !enabled) return;
        return connectMarketingFrame(frame);
    }, [consent, enabled]);
    usePageViewMeasurement(pathname, consent === 'granted' && enabled);
    return <MarketingContext.Provider value={consent}>
        {children}
        {enabled && consent === 'granted' ? <iframe ref={frame} src="/tracking/meta" title="Advertising measurement" hidden referrerPolicy="no-referrer" /> : null}
        {enabled ? <MarketingPreferences open={choice.preferences} show={choice.show} choose={choice.choose} /> : null}
    </MarketingContext.Provider>;
}
