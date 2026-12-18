import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { makeResolveVehicleSelection,makeStoredVehicleReader } from '../../../application/vehicle-selection';
import { parseEncodedVehicleContext } from '../../../interface/vehicle-context';
import { vehicleRepository } from '../vehicle';
import { resultValue } from '../../../interface/result';
import { bootstrapView } from '../../../interface/vehicle-selection';
const resolveSelection=makeResolveVehicleSelection(vehicleRepository);
export async function resolveVehicleSelection(...args:Parameters<typeof resolveSelection>){return resultValue(await resolveSelection(...args));}
const readVehicle=makeStoredVehicleReader({
  read:async()=>(await cookies()).get('nexauto_vehicle_context_v3')?.value,
  parse:parseEncodedVehicleContext,resolve:resolveVehicleSelection,
});
export const readVehicleContextState=cache(async()=>bootstrapView(await readVehicle()));
export const readStoredVehicleContext=cache(async()=>(await readVehicleContextState()).vehicle);
