'use client';
import {useState} from 'react';
import {CarFront,Plus,Trash2} from 'lucide-react';
import {VehicleFinder} from '../vehicle-finder';
import type {VehicleContext} from '@/src/domain/vehicle';
import {vehicleLabel,type AccountVehicle} from '@/src/interface/account';
import {EmptyState,Panel} from './account-ui';
import type {GarageActions} from './vehicle-actions';

export function AccountGarage({vehicles,actions}:{vehicles:AccountVehicle[];actions:GarageActions}){
  return <section className="mt-6 grid gap-5">
    <Panel title="Saved Vehicles" icon={<CarFront className="h-5 w-5"/>}>
      {vehicles.length?<div className="grid gap-4">{vehicles.map(vehicle=><GarageVehicle key={vehicle.id} vehicle={vehicle} actions={actions}/>)}</div>:<EmptyState text="No saved vehicles yet."/>}
    </Panel>
    <AddGarageVehicle actions={actions}/>
  </section>;
}
function GarageVehicle({vehicle,actions}:{vehicle:AccountVehicle;actions:GarageActions}){
  return <article className="rounded-lg border border-black/10 bg-zinc-50 p-4">
    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
      <div><h3 className="text-xl font-black">{vehicleLabel(vehicle)}</h3>
        {vehicle.label?<p className="mt-1 text-sm font-bold text-steel">{vehicle.label}</p>:null}
        {vehicle.isDefault?<p className="mt-1 text-sm font-black text-signal">Default Vehicle</p>:null}
        <p className="mt-1 text-xs font-bold text-steel">Last used {new Date(vehicle.lastUsedAt).toLocaleDateString('en-NZ')}</p>
      </div>
      <GarageButtons vehicle={vehicle} actions={actions}/>
    </div>
  </article>;
}
function GarageButtons({vehicle,actions}:{vehicle:AccountVehicle;actions:GarageActions}){
  const busy=Boolean(actions.busyId);
  return <div className="flex flex-wrap gap-2">
    <button type="button" disabled={busy} onClick={()=>void actions.findWipers(vehicle)} className="h-10 rounded bg-signal px-3 text-sm font-black text-white disabled:bg-zinc-300">
      {actions.busyId===vehicle.id?'Working...':'Find Wipers'}
    </button>
    {!vehicle.isDefault?<button type="button" disabled={busy} onClick={()=>void actions.setDefault(vehicle.id)} className="h-10 rounded border border-black/10 bg-white px-3 text-sm font-black disabled:text-steel">Set as Default</button>:null}
    <button type="button" disabled={busy} onClick={()=>void actions.remove(vehicle.id)} className="inline-flex h-10 items-center gap-2 rounded border border-black/10 bg-white px-3 text-sm font-black disabled:text-steel"><Trash2 className="h-4 w-4"/>Remove</button>
  </div>;
}
function AddGarageVehicle({actions}:{actions:GarageActions}){
  const [selection,setSelection]=useState<VehicleContext|null>(null);
  return <Panel title="Add Another Vehicle" icon={<Plus className="h-5 w-5"/>}>
    <VehicleFinder appearance="embedded" requireExact onSelect={setSelection}/>
    {selection?<div className="mt-4 rounded border border-black/10 bg-zinc-50 p-4">
      <p className="font-bold">{[selection.year,selection.make,selection.model,selection.versionLabel].filter(Boolean).join(' ')}</p>
      <button type="button" disabled={Boolean(actions.busyId)} onClick={()=>void actions.save(selection)} className="mt-3 h-11 rounded bg-ink px-4 font-black text-white disabled:bg-zinc-300">
        {actions.busyId==='new'?'Saving...':'Save to my garage'}
      </button>
    </div>:null}
  </Panel>;
}
