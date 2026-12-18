import type {CustomerAddressMutationContext,CustomerAddressRepository,CustomerAddressPatch} from '../../domain/account';
import {executeAccount} from './execute';
export function updateCustomerAddress(context:CustomerAddressMutationContext,id:string,input:CustomerAddressPatch,repository:CustomerAddressRepository){
  return executeAccount(()=>repository.update(context,id,input));
}
