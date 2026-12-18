import {addressFingerprint,type CustomerAddressRepository,type CustomerAddressMutationContext,type AddressImportCommand,type CustomerAddressInput} from '../../domain/account';
import {executeAccount} from './execute';

export function importCustomerAddresses(context:CustomerAddressMutationContext,input:AddressImportCommand,repository:CustomerAddressRepository){
  return executeAccount(async()=>{
    const seen=new Set<string>(),normalized:CustomerAddressInput[]=[];
    let skipped=0;
    for(const address of input.addresses){
      const fingerprint=addressFingerprint(address);
      if(seen.has(fingerprint)){skipped++;continue;}
      seen.add(fingerprint);normalized.push(address);
    }
    if(!normalized.length)return {imported:0,skipped,invalid:input.invalid,addresses:await repository.list(context)};
    const result=await repository.importLegacy(context,normalized);
    return {...result,skipped:result.skipped+skipped,invalid:result.invalid+input.invalid};
  });
}
