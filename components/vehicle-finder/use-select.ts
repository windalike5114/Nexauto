'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { VehicleOption } from '@/src/domain/vehicle';
import { searchFinderOptions } from '@/src/domain/vehicle-finder';

type KeyState = { options: VehicleOption[]; activeIndex: number; isOpen: boolean; open: () => void; close: () => void;
  choose: (option: VehicleOption) => void; setActive: (index: number) => void };

function handleSelectKey(event: KeyboardEvent<HTMLInputElement>, state: KeyState) {
  if (event.nativeEvent.isComposing) return;
  if (event.key === 'Escape' && state.isOpen) {
    event.preventDefault(); event.stopPropagation(); state.close();
  }
  if (event.key === 'Enter' && state.isOpen) {
    event.preventDefault();
    const option = state.options[state.activeIndex];
    if (option) state.choose(option);
  }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (!state.isOpen) { state.open(); return; }
    state.setActive(Math.max(0, Math.min(state.options.length - 1, state.activeIndex + (event.key === 'ArrowDown' ? 1 : -1))));
  }
}

function revealOption(menu: HTMLDivElement, option: HTMLElement) {
  const viewport = menu.getBoundingClientRect();
  const row = option.getBoundingClientRect();
  if (row.top < viewport.top) menu.scrollTop += row.top - viewport.top;
  else if (row.bottom > viewport.bottom) menu.scrollTop += row.bottom - viewport.bottom;
}

export function useFinderSelect(options: VehicleOption[], value: string, onChange: (value: string) => void) {
  const id = useId(), menu = useRef<HTMLDivElement>(null);
  const [isOpen, setOpen] = useState(false), [query, setQuery] = useState(''), [active, setActive] = useState(0);
  const visible = searchFinderOptions(options, query);
  const activeIndex = Math.min(active, Math.max(0, visible.length - 1));
  useEffect(() => {
    const option = document.getElementById(`${id}-option-${activeIndex}`);
    if (isOpen && menu.current && option) revealOption(menu.current, option);
  }, [id, isOpen, activeIndex, query]);
  function open() {
    setQuery('');
    setActive(Math.max(0, options.findIndex(option => option.id === value)));
    setOpen(true);
  }
  function choose(option: VehicleOption) {
    setOpen(false);
    setQuery('');
    if (option.id !== value) onChange(option.id);
  }
  const close = () => setOpen(false);
  const search = (text: string) => { setQuery(text); setActive(0); setOpen(true); };
  const keyDown = (event: KeyboardEvent<HTMLInputElement>) => handleSelectKey(event, { options: visible, activeIndex, isOpen, open, close, choose, setActive });
  return { id, menu, isOpen, query, activeIndex, visible, optionId: (index: number) => `${id}-option-${index}`, open, close, choose, search, keyDown, setActive };
}
