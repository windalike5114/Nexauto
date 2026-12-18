import {z} from 'zod';
import type {VehicleContext} from '../../domain/vehicle';
const selection=z.object({makeId:z.string().min(1),modelId:z.string().min(1),year:z.string().regex(/^\d{4}$/),
  make:z.string().default(''),model:z.string().default(''),applicationId:z.string().min(1).optional(),
  applicationIds:z.array(z.string().min(1)).max(500).optional(),variantGroup:z.string().optional()})
  .refine(value=>!value.applicationIds||new Set(value.applicationIds).size===value.applicationIds.length)
  .refine(value=>!value.applicationId||!value.applicationIds||(value.applicationIds.length===1&&value.applicationIds[0]===value.applicationId));
export function decodeCartSelection(raw:unknown):VehicleContext|null {
  if(typeof raw!=='string'||raw.length>20000)return null;
  try{const parsed=selection.safeParse(JSON.parse(raw));return parsed.success?parsed.data:null;}
  catch{return null;}
}
