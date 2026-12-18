import {compatibleRearLength,type FitmentProduct,type FitmentRepository} from '../../domain/fitment';
import type {WiperReader} from '../../domain/storefront-read';
import type {WiperRearAddon} from '../../domain/storefront';
import type {Result} from '../../domain/result';

type Dependencies={fitments:Pick<FitmentRepository,'wipers'>;wipers:Pick<WiperReader,'getWiperRearAddonByLength'>};
export function makeWiperRearSelection(deps:Dependencies){
  return async(ids:string[],front:FitmentProduct):Promise<Result<WiperRearAddon|null,{code:'WIPER_REAR_UNAVAILABLE'}>>=>{
    if(!ids.length||ids.length>500)return {ok:true,value:null};
    try{
      const length=compatibleRearLength(ids,front,await deps.fitments.wipers(ids));
      return {ok:true,value:length===null?null:await deps.wipers.getWiperRearAddonByLength(length)};
    }catch{return {ok:false,error:{code:'WIPER_REAR_UNAVAILABLE'}};}
  };
}
