import type {CustomerVehicleMutationContext,CustomerVehicleRepository,CustomerVehiclePatch} from '../../domain/account';
import {executeAccount} from './execute';
export function updateCustomerVehicleForAccount(context:CustomerVehicleMutationContext,id:string,input:CustomerVehiclePatch,repository:CustomerVehicleRepository){
  return executeAccount(()=>repository.update(context,id,input));
}
