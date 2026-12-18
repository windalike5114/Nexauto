'use client';

import { useId, useState } from 'react';
import { Search } from 'lucide-react';
import { groupFinderOptions, searchFinderOptions } from '@/src/domain/vehicle-finder';
import type { VehicleOption } from '@/src/domain/vehicle';
import type { FinderSelectProps } from './select-types';

export function NativeFinderSelect({label,value,options,disabled,onChange,popularNames,sortAlphabetically=true,popularOrder='alphabetical'}: FinderSelectProps) {
  const id=useId();
  const [searching,setSearching]=useState(false),[search,setSearch]=useState({options,query:''});
  const query=search.options===options?search.query:'';
  const visible=searchFinderOptions(options,query);
  const groups=groupFinderOptions(visible,popularNames,sortAlphabetically,popularOrder);
  const selected=options.find(option=>option.id===value);
  function choose(next: string) {
    setSearch({options,query:''});setSearching(false);onChange(next);
  }
  return <div className="min-w-0 text-xs font-black text-steel">
    <label htmlFor={id}>{label}</label>
    <div className="mt-1 flex min-w-0 gap-1.5">
      <select id={id} aria-label={label} value={value} disabled={disabled} onChange={event=>choose(event.target.value)}
        className="h-11 min-w-0 flex-1 rounded-lg border border-black/10 bg-white px-2 text-base font-bold text-ink focus:border-signal focus:outline-none focus:ring-1 focus:ring-signal disabled:bg-zinc-200 disabled:text-zinc-500">
        <option value="">Select {label.toLowerCase()}</option>
        {selected&&!visible.some(option=>option.id===value)?<option value={selected.id}>{selected.name}</option>:null}
        {groups.popular.length?<optgroup label={`Popular ${label.toLowerCase()}s`}><NativeOptions options={groups.popular}/></optgroup>:null}
        {groups.other.length?<optgroup label={groups.popular.length?`Other ${label.toLowerCase()}s`:label}><NativeOptions options={groups.other}/></optgroup>:null}
      </select>
      <button type="button" aria-label={`Search ${label.toLowerCase()}`} aria-expanded={searching} aria-controls={`${id}-search`} disabled={disabled}
        onClick={()=>{setSearching(!searching);setSearch({options,query:''});}}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-black/10 bg-white text-ink disabled:bg-zinc-200 disabled:text-zinc-500">
        <Search className="h-4 w-4" aria-hidden/>
      </button>
    </div>
    {searching?<div className="mt-2">
      <input id={`${id}-search`} type="search" aria-label={`Filter ${label.toLowerCase()}`} value={query} disabled={disabled} autoComplete="off"
        placeholder={`Type to filter ${label.toLowerCase()}`} onChange={event=>setSearch({options,query:event.target.value})}
        className="h-11 w-full rounded-lg border border-black/15 bg-white px-3 text-base font-normal text-ink focus:border-signal focus:outline-none focus:ring-1 focus:ring-signal"/>
      {!visible.length?<p role="status" className="mt-1 font-normal">No matching options</p>:null}
    </div>:null}
  </div>;
}

function NativeOptions({options}:{options: VehicleOption[]}) {
  return options.map(option=><option key={option.id} value={option.id}>{option.name}</option>);
}
