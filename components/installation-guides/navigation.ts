'use client';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { guideNumberFromHash, guideNumberFromTopic, type InstallationGuide } from '@/src/interface/installation-guides';
import type { GuideMatch } from '@/src/domain/installation-guides';

function scrollToGuide(number: string) {
  requestAnimationFrame(() => {
    document.getElementById(`adapter-${number}`)?.scrollIntoView({ block: 'start', behavior: 'auto' });
    document.getElementById(`guide-toggle-${number}`)?.focus({ preventScroll: true });
  });
}

function useGuideHeaderOffset(container: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const header = document.querySelector('header');
    if (!header) return;
    const update = () => container.current?.style.setProperty('--guide-header-offset', `${Math.ceil(header.getBoundingClientRect().height + 20)}px`);
    const observer = new ResizeObserver(update);
    observer.observe(header);
    update();
    return () => observer.disconnect();
  }, [container]);
}

function useSelectedGuide(guides: InstallationGuide[], match: GuideMatch, ready: boolean, vehicleKey: string, setOpen: (number: string | null) => void) {
  const initialized = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || initialized.current === vehicleKey) return;
    const firstVisit = initialized.current === null;
    initialized.current = vehicleKey;
    const explicit = guideNumberFromHash(window.location.hash, guides);
    const number = firstVisit && window.location.hash.startsWith('#adapter-') ? explicit : guideNumberFromTopic(match);
    setOpen(number);
    if (!firstVisit) window.history.replaceState(window.history.state, '', number ? `#adapter-${number}` : '#adapter-references');
    if (number) scrollToGuide(number);
  }, [guides, match, ready, vehicleKey, setOpen]);
}

export function useGuideNavigation(guides: InstallationGuide[], match: GuideMatch, ready: boolean, vehicleKey: string) {
  const [open, setOpen] = useState<string | null>(null);
  const container = useRef<HTMLElement>(null);
  useGuideHeaderOffset(container);
  useSelectedGuide(guides, match, ready, vehicleKey, setOpen);
  useEffect(() => {
    const followHash = () => {
      const number = guideNumberFromHash(window.location.hash, guides);
      if (number) { setOpen(number); scrollToGuide(number); }
    };
    window.addEventListener('hashchange', followHash);
    return () => window.removeEventListener('hashchange', followHash);
  }, [guides]);
  function toggle(number: string) {
    const row = document.getElementById(`adapter-${number}`);
    const top = row?.getBoundingClientRect().top;
    const next = open === number ? null : number;
    setOpen(next);
    window.history.replaceState(window.history.state, '', next ? `#adapter-${next}` : '#adapter-references');
    requestAnimationFrame(() => {
      if (top !== undefined && row) window.scrollBy({ top: row.getBoundingClientRect().top - top, behavior: 'auto' });
    });
  }
  function reveal(match: GuideMatch) {
    const number = guideNumberFromTopic(match);
    setOpen(number);
    window.history.replaceState(window.history.state, '', number ? `#adapter-${number}` : '#adapter-references');
    if (number) scrollToGuide(number);
  }
  return { open, toggle, reveal, container };
}
