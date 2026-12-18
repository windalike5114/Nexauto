import type {SupabaseClient} from '@supabase/supabase-js';
import {mapVehicle,parseVehicleDeletion} from './vehicle-rows';
import type {CustomerVehicleMutationContext,CustomerVehicleInput,CustomerVehiclePatch} from '../../domain/account';
import { CustomerVehicleError } from '@/src/domain/account';
import type { CustomerVehicleRepository } from '@/src/domain/account';
import { isVehicleCatalogApplicationId } from '../../domain/identity';
function repositoryError(error: { code?: string; message?: string }) {
  if (error.message?.includes("vehicle_not_found") || error.message?.includes("vehicle_application_not_found")) {
    return new CustomerVehicleError("CUSTOMER_VEHICLE_NOT_FOUND", "Vehicle was not found.");
  }
  if (error.message?.includes("customer_profile_not_found")) {
    return new CustomerVehicleError("CUSTOMER_VEHICLE_OWNERSHIP_FAILED", "Customer profile was not found.");
  }
  return new CustomerVehicleError("CUSTOMER_VEHICLE_REPOSITORY_FAILED", "Vehicle request could not be completed.");
}
export function makeAccountVehicleRepository(database:()=>SupabaseClient):CustomerVehicleRepository{return {save:(context,input)=>saveVehicle(database,context,input),
update:(context,vehicleId,input)=>updateVehicle(database,context,vehicleId,input),
delete:(context,vehicleId)=>deleteVehicle(database,context,vehicleId),
setDefault:(context,vehicleId)=>setDefaultVehicle(database,context,vehicleId)};}
async function saveVehicle(database:()=>SupabaseClient,context:CustomerVehicleMutationContext,input:CustomerVehicleInput) {
      const isCatalogApplication = isVehicleCatalogApplicationId(input.applicationId);
      if (!isCatalogApplication) {
        throw new CustomerVehicleError("CUSTOMER_VEHICLE_NOT_FOUND", "Vehicle is no longer available in the current catalogue.");
      }
      const { data, error } = await database().rpc("save_customer_vehicle_v5", {
        p_auth_user_id: context.authUserId,
        p_vehicle_catalog_application_id: input.applicationId,
        p_year: input.year,
        p_label: input.label,
        p_source: input.source,
        p_is_default: input.isDefault
      });
      if (error) throw repositoryError(error);
      if (!data) throw new CustomerVehicleError("CUSTOMER_VEHICLE_REPOSITORY_FAILED", "Vehicle could not be saved.");
      return mapVehicle(data);
    }
async function updateVehicle(database:()=>SupabaseClient,context:CustomerVehicleMutationContext,vehicleId:string,input:CustomerVehiclePatch) {
      const { data, error } = await database().rpc("update_customer_vehicle", {
        p_auth_user_id: context.authUserId,
        p_vehicle_id: vehicleId,
        p_label: input.label
      });
      if (error) throw repositoryError(error);
      if (!data) throw new CustomerVehicleError("CUSTOMER_VEHICLE_NOT_FOUND", "Vehicle was not found.");
      return mapVehicle(data);
    }
async function deleteVehicle(database:()=>SupabaseClient,context:CustomerVehicleMutationContext,vehicleId:string) {
      const { data, error } = await database().rpc("delete_customer_vehicle", {
        p_auth_user_id: context.authUserId,
        p_vehicle_id: vehicleId
      });
      if (error) throw repositoryError(error);
      const row = parseVehicleDeletion(data);
      return {
        deletedVehicleId: row?.deleted_vehicle_id ?? vehicleId,
        replacementDefaultVehicleId: row?.replacement_default_vehicle_id ?? null
      };
    }
async function setDefaultVehicle(database:()=>SupabaseClient,context:CustomerVehicleMutationContext,vehicleId:string) {
      const { data, error } = await database().rpc("set_default_customer_vehicle", {
        p_auth_user_id: context.authUserId,
        p_vehicle_id: vehicleId
      });
      if (error) throw repositoryError(error);
      if (!data) throw new CustomerVehicleError("CUSTOMER_VEHICLE_NOT_FOUND", "Vehicle was not found.");
      return mapVehicle(data);
    }
