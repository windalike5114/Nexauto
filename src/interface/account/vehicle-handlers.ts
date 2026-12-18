import {z} from 'zod';
import type {CustomerVehicleRepository} from '../../domain/account';
import {saveCustomerVehicleForAccount,updateCustomerVehicleForAccount,deleteCustomerVehicleForAccount,setDefaultCustomerVehicleForAccount} from '../../application/account';
import {CustomerVehicleInputSchema,CustomerVehiclePatchSchema} from '../account-validation';
import {accountBody,accountResourceId,accountResult,ownedResource,type AccountOwnerReader} from '../owned-resource';

type Dependencies={owner:AccountOwnerReader;repository:CustomerVehicleRepository};
const bodyRecord=z.record(z.string(),z.unknown());
const defaultCommand=z.strictObject({id:accountResourceId,isDefault:z.literal(true)});
const queryId=z.object({ids:z.tuple([accountResourceId]),keys:z.array(z.literal('id'))}).transform(value=>value.ids[0]);
export function makeAccountVehicleHandlers(deps:Dependencies){
  return {POST:(request:Request)=>ownedResource(request,deps.owner,async owner=>{
    const input=await accountBody(request,CustomerVehicleInputSchema);
    return accountResult(await saveCustomerVehicleForAccount(owner.context,input,deps.repository),vehicle=>({vehicle}));
  }),PATCH:(request:Request)=>ownedResource(request,deps.owner,async owner=>{
    const input=await accountBody(request,bodyRecord),id=accountResourceId.parse(input.id);
    if(input.isDefault===true){defaultCommand.parse(input);return accountResult(await setDefaultCustomerVehicleForAccount(owner.context,id,deps.repository),vehicle=>({vehicle}));}
    return accountResult(await updateCustomerVehicleForAccount(owner.context,id,CustomerVehiclePatchSchema.parse(input),deps.repository),vehicle=>({vehicle}));
  }),DELETE:(request:Request)=>ownedResource(request,deps.owner,async owner=>{
    const query=new URL(request.url).searchParams,id=queryId.parse({ids:query.getAll('id'),keys:[...query.keys()]});
    return accountResult(await deleteCustomerVehicleForAccount(owner.context,id,deps.repository),value=>value);
  })};
}
