'use client';
import {useEffect, useRef, useState} from 'react';
import type {TouchEvent} from 'react';

function useAutomaticRotation() {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setAllowed(!reduced.matches && !document.hidden);
    update();
    reduced.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      reduced.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return allowed;
}

export function useHeroCarousel(count: number) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const touch = useRef<{x: number; y: number} | null>(null);
  const autoAllowed = useAutomaticRotation();
  useEffect(() => {
    if (!autoAllowed || hovered || focused) return;
    const timer = window.setTimeout(() => setActiveIndex(index => (index + 1) % count), 6500);
    return () => window.clearTimeout(timer);
  }, [activeIndex, autoAllowed, hovered, focused, count]);
  function select(index: number) {
    setActiveIndex((index + count) % count);
  }
  function onTouchStart(event: TouchEvent<HTMLElement>) {
    const point = event.touches[0];
    touch.current = point ? {x: point.clientX, y: point.clientY} : null;
  }
  function onTouchEnd(event: TouchEvent<HTMLElement>) {
    const start = touch.current, end = event.changedTouches[0];
    touch.current = null;
    if (!start || !end) return;
    const distance = start.x - end.clientX;
    if (Math.abs(distance) < 45 || Math.abs(distance) <= Math.abs(start.y - end.clientY)) return;
    select(activeIndex + (distance > 0 ? 1 : -1));
  }
  return {activeIndex, setHovered, setFocused, select, onTouchStart, onTouchEnd};
}
