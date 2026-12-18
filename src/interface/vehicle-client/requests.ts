import { z } from 'zod';
import { application,model,applicationGroupsOutput } from '../vehicle';
import { requestVehicleProof } from '../vehicle-challenge';
import { usesCloudflareFitmentProtection } from '../fitment-mode';
export class VehicleLookupError extends Error {constructor(message:string,readonly retryAt=0){super(message);}}
type Parser<T>={parse:(raw:unknown)=>T};
async function requestVehicleOptions(url:string,transport:typeof fetch,now:()=>number,proof:(url:string)=>Promise<string>){
    try{
      const headers = new Headers();
      if (url.split('?')[0] === '/api/vehicles/applications' && !usesCloudflareFitmentProtection()) {
        headers.set('x-turnstile-token', await proof(url));
      }
      const response=await transport(url,{headers,cache:'no-store',signal:AbortSignal.timeout(12000)});
      if(!response.ok){
        const seconds=[429,503].includes(response.status)?Math.min(86400,Math.max(1,Math.ceil(Number(response.headers.get('retry-after'))||10))):0;
        throw new VehicleLookupError(response.status===429?'Vehicle lookup limit reached. Please wait before retrying.':'Could not load vehicles. Please retry.',now()+seconds*1000);
      }
      return z.object({ok:z.literal(true),data:z.unknown()}).parse(await response.json()).data;
    }catch(error){if(error instanceof VehicleLookupError)throw error;throw new VehicleLookupError('Could not load vehicles. Please retry.');}
}
export function makeVehicleLookupClient(transport:typeof fetch=fetch,now:()=>number=Date.now,proof:(url:string)=>Promise<string>=requestVehicleProof) {
  const cache=new Map<string,{expires:number;promise:Promise<unknown>;cooldown?:boolean}>();
  return {
    forget:(url:string)=>{const entry=cache.get(url);if(!entry?.cooldown||entry.expires<=now())cache.delete(url);},
    async load<T>(url:string,parser:Parser<T>):Promise<T>{
      let entry=cache.get(url);
      if(entry&&entry.expires<=now()){cache.delete(url);entry=undefined;}
      if(!entry){
        if(cache.size>=64){const oldest=cache.keys().next().value;if(oldest)cache.delete(oldest);}
        entry={expires:now()+60000,promise:requestVehicleOptions(url,transport,now,proof)};cache.set(url,entry);
      }
      try{return parser.parse(await entry.promise);}
      catch(error){
        if(cache.get(url)===entry){if(error instanceof VehicleLookupError&&error.retryAt>now()){entry.expires=error.retryAt;entry.cooldown=true;}else cache.delete(url);}
        if(error instanceof VehicleLookupError)throw error;throw new VehicleLookupError('Vehicle options changed. Please retry.');
      }
    },
  };
}
const option=z.object({id:z.string(),name:z.string()});
export const makesPayload=z.object({makes:z.array(option).max(100)});
export const modelsPayload=z.object({models:z.array(model).max(500)});
export const yearsPayload=z.object({years:z.array(z.number().int().min(1886).max(2100)).max(500)});
export const applicationsPayload=z.object({applications:z.array(application).max(500),groups:applicationGroupsOutput})
  .refine(value=>new Set(value.applications.map(app=>app.id)).size===value.applications.length)
  .refine(value=>value.groups.flatMap(group=>group.applicationIds).length===value.applications.length&&new Set(value.groups.flatMap(group=>group.applicationIds)).size===value.applications.length&&value.groups.every(group=>group.applicationIds.every(id=>value.applications.some(app=>app.id===id))));
export const vehicleLookupClient=makeVehicleLookupClient();
export const readMakes=(url:string)=>vehicleLookupClient.load(url,makesPayload);
export const readModels=(url:string)=>vehicleLookupClient.load(url,modelsPayload);
export const readYears=(url:string)=>vehicleLookupClient.load(url,yearsPayload);
export const readApplications=(url:string)=>vehicleLookupClient.load(url,applicationsPayload);
