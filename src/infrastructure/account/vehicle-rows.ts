import {z} from 'zod';
import type {CustomerVehicle} from '../../domain/account';
const row=z.object({id:z.string().uuid(),vehicle_catalog_application_id:z.string().nullable(),label:z.string().nullable(),make_snapshot:z.string(),model_snapshot:z.string(),
  year:z.number().int(),source:z.string(),is_default:z.boolean(),last_used_at:z.string()});
const deletion=z.object({deleted_vehicle_id:z.string().uuid(),replacement_default_vehicle_id:z.string().uuid().nullable()});
export function mapVehicle(value:unknown):CustomerVehicle{
  const data=row.parse(value);return {id:data.id,applicationId:data.vehicle_catalog_application_id,label:data.label,make:data.make_snapshot,model:data.model_snapshot,
    year:data.year,source:data.source,isDefault:data.is_default,lastUsedAt:data.last_used_at};
}
export function parseVehicleDeletion(value:unknown){return deletion.parse(Array.isArray(value)?value[0]:value);}
