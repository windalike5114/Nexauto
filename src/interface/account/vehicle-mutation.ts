import {z} from 'zod';
import {isCompleteVehicleContext,isCanonicalVehicleContext,type VehicleContext} from '../../domain/vehicle';
import type {Result} from '../../domain/result';
import {accountVehicleSchema} from './schemas';
type Command={action:'save';vehicle:VehicleContext}|{action:'default'|'delete';id:string};
const deleted=z.object({deletedVehicleId:z.string().uuid(),replacementDefaultVehicleId:z.string().uuid().nullable()});
export async function mutateAccountVehicle(command:Command,context:{userId:string;transport?:typeof fetch}):Promise<Result<void,{message:string}>> {
  if(!z.string().uuid().safeParse(context.userId).success)return {ok:false,error:{message:'Refresh your signed-in account before trying again.'}};
  if(command.action==='save'&&(!isCompleteVehicleContext(command.vehicle)||!isCanonicalVehicleContext(command.vehicle)))return {ok:false,error:{message:'Please choose an exact vehicle first.'}};
  if(command.action!=='save'&&!z.string().uuid().safeParse(command.id).success)return {ok:false,error:{message:'The saved vehicle is invalid.'}};
  const method=command.action==='save'?'POST':command.action==='default'?'PATCH':'DELETE';
  const body=command.action==='save'?{applicationId:command.vehicle.applicationId,applicationKind:'canonical',year:Number(command.vehicle.year),source:'account'}
    :command.action==='default'?{id:command.id,isDefault:true}:undefined;
  try{
    const response=await(context.transport??fetch)('/api/account/vehicles'+(command.action==='delete'?'?id='+encodeURIComponent(command.id):''),
      {method,credentials:'same-origin',cache:'no-store',headers:{'X-Account-User':context.userId,...(body?{'Content-Type':'application/json'}:{})},
        ...(body?{body:JSON.stringify(body)}:{})});
    const value:unknown=await response.json();
    const parsed=command.action==='delete'?deleted.safeParse(value):z.object({vehicle:accountVehicleSchema}).safeParse(value);
    if(response.ok&&parsed.success)return {ok:true,value:undefined};
  }catch{/* A failed or malformed response never counts as a saved vehicle. */}
  return {ok:false,error:{message:'Could not update your saved vehicles. Refresh your account and retry.'}};
}
