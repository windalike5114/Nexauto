import { VehicleLookupError } from './requests';
export type LookupState<T>={key:string;value:T|null;pending:boolean;error:string;retryAt:number};
export function lookupView<T>(key:string,state:LookupState<T>):LookupState<T>{
  if(!key)return {key,value:null,pending:false,error:'',retryAt:0};
  return state.key===key?state:{key,value:null,pending:true,error:'',retryAt:0};
}
export function beginLookup<T>(key:string,read:(key:string)=>Promise<T>,publish:(value:LookupState<T>)=>void){
  let active=true;
  publish({key,value:null,pending:Boolean(key),error:'',retryAt:0});
  if(key)Promise.resolve().then(()=>read(key)).then(value=>{
    if(active)publish({key,value,pending:false,error:'',retryAt:0});
  },error=>{
    if(active)publish({key,value:null,pending:false,error:error instanceof VehicleLookupError?error.message:'Could not load vehicles. Please retry.',retryAt:error instanceof VehicleLookupError?error.retryAt:0});
  });
  return ()=>{active=false;};
}
