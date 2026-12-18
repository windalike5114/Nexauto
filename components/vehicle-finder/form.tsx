'use client';
import { Loader2,Search } from 'lucide-react';
import type { VehicleContext } from '@/src/domain/vehicle';
import type {FinderMode,FinderIntent} from '@/src/domain/vehicle-finder';
import { FinderFields } from './fields';
import { useVehicleFinder,type VehicleFinderState } from './use-finder';

type Props = { appearance?: 'full'|'compact'|'embedded';initialSelection?: VehicleContext | null;initialMode?:FinderMode;intent?:FinderIntent;requireExact?:boolean;title?:string;submitLabel?:string;onSelect: (context: VehicleContext) => void };
export function VehicleFinder({appearance='full',initialSelection=null,initialMode='quick',intent='browse',requireExact=false,title='Find compatible parts',submitLabel='Use this vehicle',onSelect}: Props) {
  const state = useVehicleFinder(initialSelection,onSelect,initialMode,requireExact,intent);
  const isEmbedded = appearance === 'embedded',isCompact = appearance === 'compact';
  return <section className={isEmbedded ? 'text-ink' : `${isCompact ? 'rounded-xl p-3 sm:p-4' : 'rounded-2xl p-4 sm:p-5'} border border-black/10 bg-white text-ink shadow-panel`}>
    {!isEmbedded?<h2 className={`${isCompact ? 'text-base' : 'text-xl'} font-black`}>{title}</h2>:null}
    {!requireExact?<FinderModes state={state}/>:null}
    <FinderFields state={state} isCompact={isCompact}/>
    {!state.isDetailed&&state.access==='open' ? <FinderCode state={state}/> : null}
    <FinderSubmit state={state} label={submitLabel}/>
    {state.isDraftRefinement?<div className="mt-3 flex flex-wrap gap-3">
      <button type="button" onClick={state.cancelRefinement} className="min-h-11 rounded-lg border border-black/20 px-4 text-sm font-black">Cancel confirmation</button>
      <button type="button" onClick={state.clearDraft} className="min-h-11 rounded-lg border border-signal px-4 text-sm font-black text-signal">Clear vehicle</button>
    </div>:null}
    {state.error ? <div role="alert" className="mt-3 text-sm font-bold text-signal">
      <p>{state.error}</p><button type="button" disabled={!state.canRetry} onClick={state.retry} className="mt-2 min-h-10 underline disabled:opacity-50">Retry vehicle lookup</button>
    </div> : null}
  </section>;
}

function FinderModes({state}: {state: VehicleFinderState}) {
  return <div className="mt-3 inline-flex rounded-lg border border-black/10 bg-zinc-50 p-1" role="group" aria-label="Vehicle search mode">
    <button type="button" aria-pressed={state.mode === 'quick'} onClick={() => state.changeMode('quick')}
      className={`rounded-md px-3 py-2 text-xs font-black ${state.mode === 'quick' ? 'bg-ink text-white' : 'text-steel'}`}>Quick search</button>
    <button type="button" aria-pressed={state.mode === 'professional'} onClick={() => state.changeMode('professional')}
      className={`rounded-md px-3 py-2 text-xs font-black ${state.mode === 'professional' ? 'bg-ink text-white' : 'text-steel'}`}>Professional search</button>
  </div>;
}

function FinderCode({state}: {state: VehicleFinderState}) {
  return <details className="mt-3 text-xs font-bold text-steel">
    <summary className="flex min-h-11 cursor-pointer items-center">Use chassis or engine code</summary>
    <label className="mt-2 block">Exact code<input aria-label="Chassis or engine code" value={state.selection.code}
      onChange={event => state.changeDetail('code',event.target.value)} placeholder="e.g. NZE161 or 1NZ-FE" className="mt-1 h-10 w-full rounded-lg border border-black/15 px-3 text-ink"/></label>
    {state.selection.code && !state.options.candidates.length ? <p className="mt-2">No matching code for this year.</p> : null}
  </details>;
}

function FinderSubmit({state,label}: {state: VehicleFinderState;label:string}) {
  const count = state.options.selectedMembers.length;
  return <>
    <button type="button" disabled={!state.canSubmit} onClick={state.submit}
      className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-signal px-5 text-sm font-black text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-zinc-300">
      {state.isBusy ? <Loader2 className="h-4 w-4 animate-spin"/> : <Search className="h-4 w-4"/>}{label}
    </button>
    {state.isDetailed && count > 1 ? <p role="status" className="mt-3 text-xs font-bold text-steel">This configuration needs further checking. Please contact us for help.</p> : null}
  </>;
}
