import type {CustomerVehicleMutationContext,CustomerVehicleRepository} from '../../domain/account';
import {executeAccount} from './execute';
export function deleteCustomerVehicleForAccount(context:CustomerVehicleMutationContext,id:string,repository:CustomerVehicleRepository){
  return executeAccount(()=>repository.delete(context,id));
}
