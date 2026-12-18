'use client';
import { useEffect, useState } from 'react';
import { consentKey, syncAdvertisingConsent } from '@/src/interface/marketing';
import type { MarketingConsent } from './context';

export function useMarketingChoice(enabled: boolean, defaultEnabled = false) {
    const [consent, setConsent] = useState<MarketingConsent>('unknown');
    const [preferences, setPreferences] = useState(false);
    useEffect(() => {
        if (!enabled) return;
        function read() {
            try {
                const saved = localStorage.getItem(consentKey);
                if (saved === 'granted' || saved === 'denied') {
                    syncAdvertisingConsent(saved === 'granted');
                    setConsent(saved);
                }
                else {
                    syncAdvertisingConsent(defaultEnabled, 'nz_default');
                    setConsent(defaultEnabled ? 'granted' : 'unknown');
                }
            } catch { syncAdvertisingConsent(false); setConsent('denied'); }
        }
        read();
        function synchronize(event: StorageEvent) { if (event.key === consentKey || event.key === null) read(); }
        window.addEventListener('storage', synchronize);
        return () => window.removeEventListener('storage', synchronize);
    }, [enabled, defaultEnabled]);
    function choose(allow: boolean) {
        const next = allow ? 'granted' : 'denied';
        try { localStorage.setItem(consentKey, next); }
        catch { syncAdvertisingConsent(false); setConsent('denied'); setPreferences(false); return; }
        syncAdvertisingConsent(allow);
        setConsent(next);
        setPreferences(false);
    }
    return { consent, preferences, show: () => setPreferences(true), choose };
}
