import type {CustomerVehicleMutationContext,CustomerVehicleRepository,CustomerVehicleInput} from '../../domain/account';
import {executeAccount} from './execute';
export function saveCustomerVehicleForAccount(context:CustomerVehicleMutationContext,input:CustomerVehicleInput,repository:CustomerVehicleRepository){
  return executeAccount(()=>repository.save(context,input));
}
