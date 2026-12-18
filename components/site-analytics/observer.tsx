'use client';

import {useEffect} from 'react';
import {usePathname} from 'next/navigation';
import {observeAnalyticsPage} from '@/src/interface/site-analytics';

export function SiteAnalyticsObserver() {
  const pathname = usePathname();
  useEffect(() => observeAnalyticsPage(pathname), [pathname]);
  return null;
}
