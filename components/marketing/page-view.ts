'use client';

import {useEffect, useRef} from 'react';
import {publicMarketingPath} from '@/src/domain/marketing';
import {emitMarketing} from '@/src/interface/marketing';

export function usePageViewMeasurement(pathname: string, allowed: boolean) {
    const recorded = useRef<{path: string; id: string} | null>(null);
    useEffect(() => {
        let active = true;
        const path = publicMarketingPath(pathname);
        queueMicrotask(() => {
            if (!active) return;
            if (!path) {recorded.current = null; return;}
            if (!allowed || !globalThis.crypto?.randomUUID) return;
            if (recorded.current?.path !== path) recorded.current = {path, id: `action_${crypto.randomUUID()}`};
            emitMarketing({name: 'PageView', page_path: path, event_id: recorded.current.id});
        });
        return () => {active = false;};
    }, [pathname, allowed]);
}
