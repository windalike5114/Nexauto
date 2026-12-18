'use client';
import {useEffect, useRef} from 'react';
import {useRouter} from 'next/navigation';
import {useCampaign} from './use-campaign';

export function CampaignBoundary() {
  const {phase} = useCampaign();
  const previous = useRef(phase);
  const router = useRouter();
  useEffect(() => {
    if (previous.current === phase) return;
    previous.current = phase;
    router.refresh();
  }, [phase, router]);
  return null;
}
