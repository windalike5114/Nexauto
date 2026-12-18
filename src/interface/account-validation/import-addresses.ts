import {LegacyCustomerAddressImportSchema,normalizeLegacyAddress} from './addresses';
import type {AddressImportCommand} from '../../domain/account';

export function parseAddressImport(value:unknown):AddressImportCommand {
  const input=LegacyCustomerAddressImportSchema.parse(value),addresses:AddressImportCommand['addresses']=[];
  let invalid=0;
  for(const address of input.addresses){
    const result=normalizeLegacyAddress(address);
    if(result.success)addresses.push(result.data);else invalid++;
  }
  return {addresses,invalid};
}
