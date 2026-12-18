import type {WiperEvidence,FitmentDecision} from '../../domain/fitment';
import {frontWiperFitmentProduct,wiperDecision} from '../../domain/fitment';
import {buildWiperFrontSingleSku,type WiperReader} from '../../domain/storefront-read';
import type {WiperSet,WiperRearAddon} from '../../domain/storefront';
import type {Result} from '../../domain/result';

type Readers=Pick<WiperReader,'getWiperSetBySku'|'getWiperSetByLengths'|'getWiperRearAddonByLength'>;
export type WiperProductMatch={front:WiperSet|null;rear:WiperRearAddon|null;decision:FitmentDecision};

async function frontProduct(readers:Readers,row:WiperEvidence) {
  if(row.frontBladeCount===1&&row.driverLengthIn&&row.passengerLengthIn===null) {
    return readers.getWiperSetBySku(buildWiperFrontSingleSku(row.driverLengthIn));
  }
  return row.frontBladeCount!==1&&row.driverLengthIn&&row.passengerLengthIn
    ? readers.getWiperSetByLengths(row.driverLengthIn,row.passengerLengthIn):null;
}

export function makeWiperProductMatches(readers:Readers) {
  return async(evidence:WiperEvidence[]):Promise<Result<WiperProductMatch[],{code:'WIPER_PRODUCTS_UNAVAILABLE'}>>=>{
    try {
      const matches=await Promise.all(evidence.slice(0,20).map(async row=>{
        const [front,rear]=await Promise.all([frontProduct(readers,row),readers.getWiperRearAddonByLength(row.rearLengthIn)]);
        const product=front?frontWiperFitmentProduct(front):{sku:'',category:'wipers'};
        return {front,rear,decision:wiperDecision([row.applicationId],product,evidence)};
      }));
      return {ok:true,value:matches};
    } catch {return {ok:false,error:{code:'WIPER_PRODUCTS_UNAVAILABLE'}};}
  };
}
