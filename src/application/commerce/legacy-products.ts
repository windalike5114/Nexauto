import {isPublicCommercialOffer,type CommercialOffer,type LegacyProductReferences} from '../../domain/commerce';
import type {Result} from '../../domain/result';
import type {CommerceError} from './offers';

export function makeReadLegacyProductSku(references:LegacyProductReferences,offers:(skus:string[])=>Promise<Result<CommercialOffer[],CommerceError>>){
  return async(slug:string):Promise<Result<string|null,CommerceError>>=>{
    try{
    const sku=references.findSku(slug);
    if(!sku)return {ok:true,value:null};
    const result=await offers([sku]);
    if(!result.ok)return result;
    const offer=result.value.find(row=>row.sku===sku);
    return {ok:true,value:offer&&isPublicCommercialOffer(offer)?sku:null};
    }catch{return {ok:false,error:'CATALOGUE_UNAVAILABLE'};}
  };
}
