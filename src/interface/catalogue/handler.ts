import { fitmentJson,hasOnlySearchParams,type FitmentRequestGuard } from '../fitment';
import { catalogueVehicleKey,catalogueFilterKey,type CatalogueRequest,type CatalogueReadError } from '../../domain/catalogue';
import type { Result } from '../../domain/result';
import type { CataloguePage } from './types';
import type { VehicleContext } from '../../domain/vehicle';
import { parseCatalogueRequest,cataloguePageResponse } from './schemas';
async function boundedJson(request:Request){
  const reader=request.body?.getReader();if(!reader)throw new Error('body');
  const chunks:Uint8Array[]=[];let size=0;
  try{for(;;){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;if(size>4096){await reader.cancel();throw new Error('large');}chunks.push(chunk.value);}}
  finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.byteLength;}
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
export function createCataloguePageHandler(deps:{read:(request:CatalogueRequest)=>Promise<Result<CataloguePage,CatalogueReadError>>;vehicle:()=>Promise<VehicleContext|null>;guard:FitmentRequestGuard}){
  return async(request:Request)=>{
    const guard=await deps.guard(request);if(guard.response)return guard.response;
    const params=new URL(request.url).searchParams;
    if(!hasOnlySearchParams(params,['makeId','modelId'])||request.method!=='POST')return fitmentJson({error:'Invalid catalogue request.'},guard,{status:400});
    if(request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()!=='application/json')return fitmentJson({error:'JSON is required.'},guard,{status:415});
    let input:CatalogueRequest;
    try{input=parseCatalogueRequest(await boundedJson(request));}catch(error){return fitmentJson({error:'Invalid catalogue parameters.'},guard,{status:error instanceof Error&&error.message==='large'?413:400});}
    try{
      const vehicle=await deps.vehicle(),make=params.get('makeId'),model=params.get('modelId');
      if(vehicle?make!==vehicle.makeId||model!==vehicle.modelId:Boolean(make||model))return fitmentJson({error:'Your selected vehicle has changed. Please try again.'},guard,{status:409});
      const result=await deps.read(input);
      if(!result.ok)return fitmentJson({error:'Could not load products. Please try again.'},guard,{status:503});
      const page=result.value;
      if(page.selectionKey!==catalogueVehicleKey(vehicle)||page.filterKey!==catalogueFilterKey(input,vehicle))return fitmentJson({error:'Your selection has changed. Please try again.'},guard,{status:409});
      const output=cataloguePageResponse.safeParse(page);
      return output.success?fitmentJson(output.data,guard):fitmentJson({error:'Could not load products.'},guard,{status:500});
    }catch{return fitmentJson({error:'Could not load products. Please try again.'},guard,{status:500});}
  };
}
