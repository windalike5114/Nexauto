import type {CustomerAddressMutationContext,CustomerAddressRepository,CustomerAddressInput} from '../../domain/account';
import {executeAccount} from './execute';
export function createCustomerAddress(context:CustomerAddressMutationContext,input:CustomerAddressInput,repository:CustomerAddressRepository){
  return executeAccount(()=>repository.create(context,input));
}
