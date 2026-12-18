"use client";

import { CheckCircle2, CircleHelp,SlidersHorizontal } from 'lucide-react';
import { useVehicleContext } from '@/components/vehicle-context';
import { sameVehicleContext, type VehicleContext } from '@/src/domain/vehicle';
import { fitmentMessage } from '@/src/interface/fitment';
import {ProductFitmentMeasurement} from '@/components/marketing';

export function ProductVehicleFitment({ checkedVehicle, status, condition }: { checkedVehicle: VehicleContext | null; status: string; condition?:string }) {
  const { vehicle, changeVehicle, refineVehicle } = useVehicleContext();
  const current = sameVehicleContext(vehicle, checkedVehicle);
  if(vehicle&&current&&status==='not-listed')return null;
  const fits = Boolean(vehicle && current && status === 'fits');
  const message = fitmentMessage(status,Boolean(vehicle),current);
  return <section aria-label="Product vehicle compatibility" className={`flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm font-bold ${fits?'border-emerald-700/20 bg-emerald-50 text-emerald-800':status==='conditional'&&current?'border-amber-400 bg-amber-50 text-amber-950':'border-black/10 bg-zinc-50 text-steel'}`}>
    {fits && vehicle ? <ProductFitmentMeasurement vehicle={vehicle}/> : null}
    {fits?<CheckCircle2 className="h-5 w-5 shrink-0"/>:<CircleHelp className="h-5 w-5 shrink-0"/>}
    <div className="min-w-0 flex-1" role="status" aria-live="polite"><p>{message}</p>{vehicle&&current&&status==='conditional'&&condition?<p className="mt-1 font-normal">{condition}</p>:null}</div>
    {!vehicle?<button type="button" onClick={changeVehicle} className="min-h-10 shrink-0 text-xs font-black text-signal underline">Select vehicle</button>:null}
    {vehicle&&current&&status==='conditional'?<button type="button" onClick={refineVehicle}
      className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-signal px-4 py-3 text-sm font-black text-white shadow-sm hover:bg-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal sm:w-auto">
      <SlidersHorizontal className="h-4 w-4" aria-hidden/>Confirm vehicle details
    </button>:null}
  </section>;
}
