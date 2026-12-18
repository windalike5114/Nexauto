'use client';
import {useEffect,useId,useRef} from 'react';
import {Download,PackageCheck,RotateCcw,Truck,X} from 'lucide-react';
import {useOrderDetails,type OrderView} from './use-order-details';
import {OrderDetailContent} from './detail-content';
import {OrderDocumentLinks} from './document-links';

const actions=[
  {view:'details',label:'View Details',Icon:PackageCheck},
  {view:'tracking',label:'Track Order',Icon:Truck},
  {view:'invoice',label:'Invoice / receipt',Icon:Download},
  {view:'reorder',label:'Reorder',Icon:RotateCcw},
] satisfies {view:OrderView;label:string;Icon:typeof PackageCheck}[];

export function OrderActions({orderId,userId}:{orderId:string;userId:string}){
  const state=useOrderDetails(orderId,userId),panelId=useId(),panel=useRef<HTMLDivElement>(null);
  const trigger=useRef<HTMLButtonElement|null>(null);
  useEffect(()=>{if(state.view)panel.current?.focus();},[state.view]);
  function close(){state.close();trigger.current?.focus();}
  return <>
    <div className="mt-4 flex flex-wrap gap-2">
      {actions.map(({view,label,Icon})=><button key={view} type="button" aria-expanded={state.view===view} aria-controls={panelId}
        onClick={event=>{trigger.current=event.currentTarget;void state.open(view);}} className="inline-flex min-h-11 items-center gap-2 rounded border border-black/15 px-3 text-sm font-semibold text-ink hover:bg-zinc-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-signal">
        <Icon className="h-4 w-4" aria-hidden="true"/>{label}
      </button>)}
    </div>
    {state.view?<div ref={panel} id={panelId} tabIndex={-1} role="region" aria-label={actions.find(action=>action.view===state.view)?.label}
      aria-busy={state.pending} className="mt-5 min-w-0 rounded-lg border border-black/10 bg-zinc-50 p-4 focus:outline-none">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h4 className="font-bold">{actions.find(action=>action.view===state.view)?.label}</h4>
        <button type="button" onClick={close} aria-label="Close order panel" className="grid h-11 w-11 shrink-0 place-items-center rounded hover:bg-zinc-200"><X className="h-5 w-5" aria-hidden="true"/></button>
      </div>
      {state.pending?<p role="status" className="text-sm text-steel">Loading order…</p>:null}
      {state.error?<p role="alert" className="text-sm text-signal">{state.error} <button type="button" onClick={()=>state.view&&void state.open(state.view)} className="min-h-11 font-bold underline">Retry</button></p>:null}
      {state.detail&&state.view!=='invoice'?<OrderDetailContent order={state.detail} view={state.view}/>:null}
      {state.documents?<OrderDocumentLinks documents={state.documents}/>:null}
    </div>:null}
  </>;
}
