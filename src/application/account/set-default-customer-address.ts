import type {CustomerAddressMutationContext,CustomerAddressRepository} from '../../domain/account';
import {executeAccount} from './execute';
export function setDefaultCustomerAddress(context:CustomerAddressMutationContext,id:string,repository:CustomerAddressRepository){
  return executeAccount(()=>repository.setDefault(context,id));
}
