"use client";

import { CarFront } from 'lucide-react';
import { useVehicleContext } from '@/components/vehicle-context';
import { vehicleContextDetails, vehicleContextLabel } from '@/src/domain/vehicle';
import { VehicleFinder } from '@/components/vehicle-finder';
import { useEffect,useRef,type RefObject } from 'react';
import { usePathname } from 'next/navigation';
import { vehicleSelectionDestination } from '@/src/interface/vehicle-session';

export function VehicleSelectionBar() {
  const pathname = usePathname();
  return pathname === '/' || pathname === '/specials' ? null : <VehicleSelectionPanel/>;
}

export function LandingVehicleSelectionBar() {
  return <VehicleSelectionPanel/>;
}

function VehicleSelectionPanel() {
  const state=useVehicleContext();
  const { vehicle, changing, selectionSession, changeVehicle, cancelChange,contextError,retrying,retryVehicle } = state;
  const editor=useRef<HTMLDivElement>(null),toggle=useRef<HTMLButtonElement>(null);
  useVehicleEditorFocus(changing,selectionSession,editor,toggle);
  if (!vehicle && !changing&&!contextError) return null;
  return <section id="current-vehicle" aria-label="Current vehicle" className="scroll-mt-40 border-b border-black/10 bg-[#F3F5F7] text-ink">
    <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
      <CarFront className="h-5 w-5 shrink-0 text-signal" aria-hidden/>
      <div className="min-w-0 flex-1"><p className="text-sm font-black">{vehicle?vehicleContextLabel(vehicle):'Choose your vehicle'}</p>{vehicle?<p className="mt-0.5 text-xs font-semibold text-steel">{vehicleContextDetails(vehicle)}</p>:null}</div>
      <button ref={toggle} type="button" onClick={changing?cancelChange:changeVehicle} aria-expanded={changing} aria-controls="global-vehicle-editor" className="inline-flex min-h-11 shrink-0 items-center rounded-lg border border-black/15 bg-white px-3 text-xs font-black text-ink hover:border-ink">{changing?'Cancel':'Change vehicle'}</button>
    </div>
    {contextError?<div className="mx-auto max-w-7xl px-4 pb-3 text-sm text-signal" role="alert"><p>{contextError}</p>{vehicle?<button type="button" disabled={retrying} onClick={retryVehicle} className="mt-1 min-h-10 font-bold underline disabled:opacity-50">{retrying?'Checking saved vehicle…':'Retry saved vehicle'}</button>:null}</div>:null}
    {changing?<VehicleEditor state={state} editor={editor}/>:null}
  </section>;
}

function useVehicleEditorFocus(changing:boolean,selectionSession:number,editor:RefObject<HTMLDivElement|null>,toggle:RefObject<HTMLButtonElement|null>){
  const wasChanging=useRef(false),opener=useRef<HTMLElement|null>(null);
  useEffect(()=>{
    if(changing){
      if(!wasChanging.current)opener.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
      editor.current?.focus({preventScroll:true});
      editor.current?.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    }else if(wasChanging.current){
      const target=opener.current?.isConnected?opener.current:toggle.current;
      target?.focus({preventScroll:true});
    }
    wasChanging.current=changing;
  },[changing,selectionSession,editor,toggle]);
}

function VehicleEditor({state,editor}:{state:ReturnType<typeof useVehicleContext>;editor:RefObject<HTMLDivElement|null>}){
  const pathname=usePathname();
  const {vehicle,editorMode,selectionSession,selectVehicle,restartVehicleSelection}=state;
  const refining=Boolean(vehicle&&editorMode==='professional');
  return <div ref={editor} tabIndex={-1} id="global-vehicle-editor" role="region" aria-labelledby="vehicle-editor-title"
    className="mx-auto max-w-7xl scroll-mt-44 border-t border-black/10 px-4 py-5 outline-none sm:px-6 lg:px-8">
    <h2 id="vehicle-editor-title" className="mb-3 text-lg font-black">{refining?'Confirm vehicle details':vehicle?'Change vehicle':'Choose a new vehicle'}</h2>
    <VehicleFinder appearance="embedded" key={selectionSession} initialMode={editorMode} initialSelection={vehicle}
      intent={refining?'refine':'change'} onSelect={selection=>selectVehicle(selection,vehicleSelectionDestination(pathname))}/>
    {vehicle?<div className="mt-4 flex justify-end">
      <button type="button" onClick={restartVehicleSelection} className="min-h-11 rounded-lg border border-signal bg-white px-5 text-sm font-black text-signal hover:bg-red-50">Clear vehicle</button>
    </div>:null}
  </div>;
}
