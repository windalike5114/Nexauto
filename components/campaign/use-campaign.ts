'use client';
import {useSyncExternalStore} from 'react';
import {blackFriday,christmas,campaignState} from '@/src/domain/campaign';

const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;
function update() {
  clearTimeout(timer);
  for (const listener of listeners) listener();
  const now = Date.now();
  const next = [blackFriday.start, blackFriday.phaseEnd, blackFriday.end, christmas.start, christmas.end].find(at => at > now);
  timer = setTimeout(update, next ? Math.min(next - now + 25, 2147483647) : 3600000);
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    window.addEventListener('focus', update);
    update();
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      clearTimeout(timer);
      window.removeEventListener('focus', update);
    }
  };
}
const phase = () => campaignState().phase;
export function useCampaign() {
  useSyncExternalStore(subscribe, phase, phase);
  return campaignState();
}
