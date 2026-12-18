import type {CustomerVehicleMutationContext,CustomerVehicleRepository} from '../../domain/account';
import {executeAccount} from './execute';
export function setDefaultCustomerVehicleForAccount(context:CustomerVehicleMutationContext,id:string,repository:CustomerVehicleRepository){
  return executeAccount(()=>repository.setDefault(context,id));
}
