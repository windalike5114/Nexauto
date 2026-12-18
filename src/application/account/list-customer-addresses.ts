import type {CustomerAddressMutationContext,CustomerAddressRepository} from '../../domain/account';
import {executeAccount} from './execute';
export function listCustomerAddresses(context:CustomerAddressMutationContext,repository:CustomerAddressRepository){
  return executeAccount(()=>repository.list(context));
}
