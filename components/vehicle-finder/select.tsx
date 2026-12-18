'use client';

import { useMemo } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import type { VehicleOption } from '@/src/domain/vehicle';
import { groupFinderOptions } from '@/src/domain/vehicle-finder';
import { useFinderSelect } from './use-select';
import { NativeFinderSelect } from './native-select';
import type { FinderSelectProps } from './select-types';
export function FinderSelect({className='',...props}: FinderSelectProps) {
  if (props.inputMode) return <SearchableFinderSelect {...props} className={className}/>;
  return <>
    <div className={`sm:hidden [@media(any-pointer:coarse)]:block ${className}`}><NativeFinderSelect {...props}/></div>
    <div className={`hidden sm:block [@media(any-pointer:coarse)]:hidden ${className}`}><SearchableFinderSelect {...props}/></div>
  </>;
}

function SearchableFinderSelect({label,value,options,disabled,onChange,popularNames,sortAlphabetically=true,popularOrder='alphabetical',className='',inputMode}: FinderSelectProps) {
  const ordered = useMemo(() => groupFinderOptions(options,popularNames,sortAlphabetically,popularOrder), [options,popularNames,sortAlphabetically,popularOrder]);
  const all = useMemo(() => [...ordered.popular,...ordered.other], [ordered]);
  const state = useFinderSelect(all,value,onChange);
  const groups = groupFinderOptions(state.visible,popularNames,sortAlphabetically,popularOrder);
  const selected = options.find(option => option.id === value);
  const showOptions = state.isOpen && !disabled;
  return <div className={`relative min-w-0 text-xs font-black text-steel ${className}`}>
    <label htmlFor={state.id}>{label}</label>
    <div className="relative mt-1">
      <input id={state.id} role="combobox" aria-autocomplete="list" autoComplete="off" autoCapitalize="none" spellCheck={false} inputMode={inputMode}
        aria-expanded={showOptions} aria-controls={showOptions?`${state.id}-list`:undefined} aria-activedescendant={showOptions&&state.visible.length?state.optionId(state.activeIndex):undefined}
        value={showOptions?state.query:selected?.name??''} placeholder={selected?.name??`Select ${label.toLowerCase()}`} disabled={disabled}
        onFocus={state.open} onClick={()=>{if(!state.isOpen)state.open();}} onChange={event=>state.search(event.target.value)}
        onKeyDown={state.keyDown} onBlur={state.close}
        className="h-11 w-full rounded-lg border border-black/10 bg-white pl-3 pr-9 text-base font-bold text-ink placeholder:font-normal placeholder:text-steel focus:border-signal focus:outline-none focus:ring-1 focus:ring-signal disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500 sm:text-sm [@media(any-pointer:coarse)]:text-base"/>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-3 top-3.5 h-4 w-4"/>
    </div>
    {showOptions?<FinderOptions label={label} value={value} groups={groups} state={state}/>:null}
  </div>;
}

function FinderOptions({label,value,groups,state}: {label:string;value:string;groups:ReturnType<typeof groupFinderOptions>;state:ReturnType<typeof useFinderSelect>}) {
  const hasResults = groups.popular.length+groups.other.length>0;
  return <div ref={state.menu} className="absolute inset-x-0 top-full z-50 mt-1 max-h-48 overflow-y-auto overscroll-contain rounded-lg border border-black/15 bg-white p-1 shadow-panel sm:max-h-64">
    <ul id={`${state.id}-list`} role="listbox" aria-label={label}>
      {groups.popular.length?<li role="presentation" className="px-2 py-2 text-[11px] font-semibold text-steel">Popular {label.toLowerCase()}s</li>:null}
      <FinderOptionRows options={groups.popular} offset={0} value={value} state={state}/>
      {groups.popular.length&&groups.other.length?<li role="presentation" className="px-2 py-2 text-[11px] font-semibold text-steel">Other {label.toLowerCase()}s</li>:null}
      <FinderOptionRows options={groups.other} offset={groups.popular.length} value={value} state={state}/>
    </ul>
    {!hasResults?<p role="status" className="px-2 py-3 text-sm font-normal">No matching options</p>:null}
  </div>;
}

function FinderOptionRows({options,offset,value,state}: {options:VehicleOption[];offset:number;value:string;state:ReturnType<typeof useFinderSelect>}) {
  return options.map((option,index) => <li key={option.id} id={state.optionId(index+offset)} role="option" aria-selected={option.id===value}
    onMouseDown={event=>event.preventDefault()} onMouseEnter={()=>state.setActive(index+offset)} onClick={()=>state.choose(option)}
    className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-2 text-sm font-semibold text-ink ${state.activeIndex===index+offset?'bg-slate-100':'hover:bg-slate-50'}`}>
    <span className="min-w-0 break-words">{option.name}</span>{option.id===value?<Check className="h-4 w-4 shrink-0 text-signal" aria-hidden/>:null}
  </li>);
}
