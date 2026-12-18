import {z} from 'zod';
import type {CustomerAddressRepository} from '../../domain/account';
import {createCustomerAddress,updateCustomerAddress,deleteCustomerAddress,setDefaultCustomerAddress,listCustomerAddresses,importCustomerAddresses} from '../../application/account';
import {accountBody,accountResourceId,accountResult,ownedResource,type AccountOwnerReader,type IdRoute} from '../owned-resource';
import {CustomerAddressInputSchema,CustomerAddressPatchSchema,parseAddressImport} from '../account-validation';
import {accountAddressSchema} from './schemas';

type Dependencies={owner:AccountOwnerReader;repository:CustomerAddressRepository};
const publicAddresses=(addresses:unknown[])=>addresses.map(address=>accountAddressSchema.parse(address));
export function makeAddressHandlers(deps:Dependencies){
  return {GET:(request:Request)=>ownedResource(request,deps.owner,async owner=>accountResult(await listCustomerAddresses(owner.context,deps.repository),addresses=>({addresses:publicAddresses(addresses)}))),
    POST:(request:Request)=>ownedResource(request,deps.owner,async owner=>{
      const input=await accountBody(request,CustomerAddressInputSchema);
      return accountResult(await createCustomerAddress(owner.context,input,deps.repository),address=>({address:accountAddressSchema.parse(address)}),201);
    }),
    PATCH:(request:Request,route:IdRoute)=>ownedResource(request,deps.owner,async owner=>{
      const id=accountResourceId.parse((await route.params).id),input=await accountBody(request,CustomerAddressPatchSchema);
      return accountResult(await updateCustomerAddress(owner.context,id,input,deps.repository),address=>({address:accountAddressSchema.parse(address)}));
    }),
    DELETE:(request:Request,route:IdRoute)=>ownedResource(request,deps.owner,async owner=>{
      const id=accountResourceId.parse((await route.params).id);
      return accountResult(await deleteCustomerAddress(owner.context,id,deps.repository),value=>value);
    }),
    DEFAULT:(request:Request,route:IdRoute)=>ownedResource(request,deps.owner,async owner=>{
      const id=accountResourceId.parse((await route.params).id);
      return accountResult(await setDefaultCustomerAddress(owner.context,id,deps.repository),address=>({address:accountAddressSchema.parse(address)}));
    }),
    IMPORT:(request:Request)=>ownedResource(request,deps.owner,async owner=>{
      const input=parseAddressImport(await accountBody(request,z.unknown()));
      return accountResult(await importCustomerAddresses(owner.context,input,deps.repository),value=>({...value,addresses:publicAddresses(value.addresses)}));
    }),
  };
}
