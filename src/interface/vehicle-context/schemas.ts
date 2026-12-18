import { z } from 'zod';
import { globalVehicleContext,isCanonicalVehicleContext,type VehicleContext } from '../../domain/vehicle';
import { decodeMemberSnapshot,encodeMemberSnapshot } from './member-snapshot';
const id=z.string().min(1).max(120),label=z.string().min(1).max(500);
const detail=z.string().max(500);
export const vehicleContextSchema=z.object({makeId:id,modelId:id,year:z.string().regex(/^\d{4}$/).refine(value=>Number(value)>=1886&&Number(value)<=2100),make:label,model:label,
  applicationId:id.optional(),applicationIds:z.array(id).min(1).max(500).optional(),generationId:id.optional(),variantId:id.optional(),
  variantName:detail.optional(),chassis:detail.optional(),bodyConfiguration:detail.optional(),engine:detail.optional(),variantGroup:z.string().min(1).max(1000).optional(),versionLabel:detail.optional()})
  .refine(value=>!value.applicationIds||new Set(value.applicationIds).size===value.applicationIds.length)
  .refine(value=>!value.applicationId||!value.applicationIds||(value.applicationIds.length===1&&value.applicationIds[0]===value.applicationId));
export function parseVehicleContext(raw:string|null):VehicleContext|null {
  if(!raw||raw.length>20000)return null;
  try {const result=vehicleContextSchema.safeParse(JSON.parse(raw));return result.success?result.data:null;}catch{return null;}
}
export function parseEncodedVehicleContext(raw:string):VehicleContext|null {
  if(raw.length>4096)return null;
  try{
    const decoded=decodeURIComponent(raw),value=z.record(z.string(),z.unknown()).parse(JSON.parse(decoded));
    const {memberSnapshot,...fields}=value;
    const ids=memberSnapshot===undefined?undefined:decodeMemberSnapshot(memberSnapshot);
    if(memberSnapshot!==undefined&&(!ids||fields.applicationIds!==undefined||fields.applicationId!==undefined))return null;
    const parsed=globalVehicleContext(parseVehicleContext(JSON.stringify(ids?{...fields,applicationIds:ids}:fields)));
    return parsed&&isCanonicalVehicleContext(parsed)?parsed:null;
  }catch{return null;}
}
export function encodeVehicleContextCookie(context:VehicleContext):string|null {
  const parsed=globalVehicleContext(parseVehicleContext(JSON.stringify(context)));
  if(!parsed)return null;
  const memberSnapshot=parsed.variantGroup&&parsed.applicationIds?encodeMemberSnapshot(parsed.applicationIds):null;
  return encodeURIComponent(JSON.stringify(memberSnapshot?{...parsed,applicationIds:undefined,memberSnapshot}:parsed));
}
export function withoutVehicleParams(value:string,clear=false){
  const url=new URL(value,'https://nexautoparts.co.nz');
  for(const key of ['makeId','modelId','year','applicationId','applicationIds','applicationKind','variantGroup','make','model','bodyChassis','vehicle','catalog'])url.searchParams.delete(key);
  if(clear)url.searchParams.delete('fit');
  url.searchParams.delete('page');
  if(['#change-vehicle','#refine-vehicle'].includes(url.hash))url.hash='';
  return `${url.pathname}${url.search}${url.hash}`;
}
