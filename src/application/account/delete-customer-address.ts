import type {CustomerAddressMutationContext,CustomerAddressRepository} from '../../domain/account';
import {executeAccount} from './execute';
export function deleteCustomerAddress(context:CustomerAddressMutationContext,id:string,repository:CustomerAddressRepository){
  return executeAccount(()=>repository.delete(context,id));
}
