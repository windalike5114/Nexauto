import type {AuditRepository} from '../../domain/audit';
import type {SupabaseClient} from '@supabase/supabase-js';
import {mapAddress,parseAddressRows,parseAddressDeletion} from './address-rows';
import { addressFingerprint, type CustomerAddressInput, type CustomerAddressPatch } from '@/src/domain/account';
import { CustomerAddressError } from '@/src/domain/account';
import type { CustomerAddress, CustomerAddressMutationContext } from '@/src/domain/account';
import type { CustomerAddressRepository } from '@/src/domain/account';
const selectColumns = "id,customer_profile_id,label,recipient_name,company,phone,line1,line2,suburb,city,region,postcode,country,is_default_shipping,created_at,updated_at";
async function rpcCreateAddress(database:()=>SupabaseClient,context: CustomerAddressMutationContext, input: CustomerAddressInput, legacyImportFingerprint: string | null) {
  const { data, error } = await database().rpc("create_customer_address", {
    p_auth_user_id: context.authUserId,
    p_label: input.label,
    p_recipient_name: input.recipientName,
    p_company: input.company,
    p_phone: input.phone,
    p_line1: input.line1,
    p_line2: input.line2,
    p_suburb: input.suburb,
    p_city: input.city,
    p_region: input.region,
    p_postcode: input.postcode,
    p_country: input.country,
    p_is_default_shipping: input.isDefaultShipping,
    p_legacy_import_fingerprint: legacyImportFingerprint
  });
  if (error) throw repositoryError(error);
  if (!data) throw new CustomerAddressError("ADDRESS_REPOSITORY_FAILED", "Address could not be saved.");
  return mapAddress(data);
}
function toPatch(input: CustomerAddressPatch) {
  const patch: Record<string, unknown> = {};
  if ("label" in input) patch.label = input.label;
  if ("recipientName" in input) patch.recipient_name = input.recipientName;
  if ("company" in input) patch.company = input.company;
  if ("phone" in input) patch.phone = input.phone;
  if ("line1" in input) patch.line1 = input.line1;
  if ("line2" in input) patch.line2 = input.line2;
  if ("suburb" in input) patch.suburb = input.suburb;
  if ("city" in input) patch.city = input.city;
  if ("region" in input) patch.region = input.region;
  if ("postcode" in input) patch.postcode = input.postcode;
  if ("country" in input) patch.country = input.country;
  return patch;
}
function addressFingerprintFromAddress(address: CustomerAddress) {
  return addressFingerprint({
    label: address.label ?? "Home",
    recipientName: address.recipientName,
    company: address.company,
    phone: address.phone,
    line1: address.line1,
    line2: address.line2,
    suburb: address.suburb,
    city: address.city,
    region: address.region,
    postcode: address.postcode,
    country: address.country,
    isDefaultShipping: address.isDefaultShipping
  });
}
function isUniqueImportConflict(error: unknown) {
  return error instanceof CustomerAddressError && error.message.includes("duplicate");
}
function repositoryError(error: { code?: string; message?: string }) {
  if (error.message?.includes("address_not_found")) return new CustomerAddressError("ADDRESS_NOT_FOUND", "Address was not found.");
  if (error.message?.includes("customer_profile_not_found")) return new CustomerAddressError("ADDRESS_OWNERSHIP_FAILED", "Customer profile was not found.");
  if (error.code === "23505") return new CustomerAddressError("ADDRESS_REPOSITORY_FAILED", "Address duplicate detected.");
  return new CustomerAddressError("ADDRESS_REPOSITORY_FAILED", "Address request could not be completed.");
}
async function recordAddressAudit(writer:AuditRepository,eventType:string,context:CustomerAddressMutationContext,addressId:string|null,metadata:Record<string,unknown>){
  try{await writer.write({eventType,entityType:'customer_address',entityId:addressId,actorType:'system',actorId:context.authUserId,
    summary:'Customer address operation completed.',metadata:{...metadata,initiator:'customer',customerProfileId:context.customerProfileId}});}
  catch{console.warn('account.address.audit_unavailable',{eventType,addressId});}
}
export function makeAccountAddressRepository(database:()=>SupabaseClient,writer:AuditRepository):CustomerAddressRepository{return {list:(context)=>listAddresses(database,context),
create:(context,input)=>createAddress(database,writer,context,input),
update:(context,addressId,input)=>updateAddress(database,writer,context,addressId,input),
delete:(context,addressId)=>deleteAddress(database,writer,context,addressId),
setDefault:(context,addressId)=>setDefaultAddress(database,writer,context,addressId),
importLegacy:(context,inputs)=>importAddresses(database,writer,context,inputs)};}
async function listAddresses(database:()=>SupabaseClient,context:CustomerAddressMutationContext) {
      const { data, error } = await database()
        .from("customer_addresses")
        .select(selectColumns)
        .eq("customer_profile_id", context.customerProfileId)
        .order("is_default_shipping", { ascending: false })
        .order("updated_at", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw repositoryError(error);
      return parseAddressRows(data ?? []);
    }
async function createAddress(database:()=>SupabaseClient,writer:AuditRepository,context:CustomerAddressMutationContext,input:CustomerAddressInput) {
      const address = await rpcCreateAddress(database, context, input, null);
      await recordAddressAudit(writer,"customer_address_created", context, address.id, { default: address.isDefaultShipping });
      return address;
    }
async function updateAddress(database:()=>SupabaseClient,writer:AuditRepository,context:CustomerAddressMutationContext,addressId:string,input:CustomerAddressPatch) {
      const patch = toPatch(input);
      let address: CustomerAddress | null = null;

      if (Object.keys(patch).length) {
        const { data, error } = await database()
          .from("customer_addresses")
          .update(patch)
          .eq("id", addressId)
          .eq("customer_profile_id", context.customerProfileId)
          .select(selectColumns)
          .maybeSingle();
        if (error) throw repositoryError(error);
        if (!data) throw new CustomerAddressError("ADDRESS_NOT_FOUND", "Address was not found.");
        address = mapAddress(data);
      }

      if (input.isDefaultShipping) {
        address = await setDefaultAddress(database,writer, context, addressId);
      }

      if (!address) {
        const addresses = await listAddresses(database, context);
        address = addresses.find((entry) => entry.id === addressId) ?? null;
      }

      if (!address) throw new CustomerAddressError("ADDRESS_NOT_FOUND", "Address was not found.");
      await recordAddressAudit(writer,"customer_address_updated", context, addressId, { default: address.isDefaultShipping });
      return address;
    }
async function deleteAddress(database:()=>SupabaseClient,writer:AuditRepository,context:CustomerAddressMutationContext,addressId:string) {
      const { data, error } = await database().rpc("delete_customer_address", {
        p_auth_user_id: context.authUserId,
        p_address_id: addressId
      });
      if (error) throw repositoryError(error);
      const row = parseAddressDeletion(data);
      await recordAddressAudit(writer,"customer_address_deleted", context, addressId, {
        replacementDefaultAddressId: row?.replacement_default_address_id ?? null
      });
      return {
        deletedAddressId: row?.deleted_address_id ?? addressId,
        replacementDefaultAddressId: row?.replacement_default_address_id ?? null
      };
    }
async function setDefaultAddress(database:()=>SupabaseClient,writer:AuditRepository,context:CustomerAddressMutationContext,addressId:string) {
      const { data, error } = await database().rpc("set_default_customer_address", {
        p_auth_user_id: context.authUserId,
        p_address_id: addressId
      });
      if (error) throw repositoryError(error);
      if (!data) throw new CustomerAddressError("ADDRESS_NOT_FOUND", "Address was not found.");
      const address = mapAddress(data);
      await recordAddressAudit(writer,"customer_address_default_changed", context, addressId, {});
      return address;
    }
async function importAddresses(database:()=>SupabaseClient,writer:AuditRepository,context:CustomerAddressMutationContext,inputs:CustomerAddressInput[]) {
      const current = await listAddresses(database, context);
      const existing = new Set(current.map(addressFingerprintFromAddress));
      const imported: CustomerAddress[] = [];
      let skipped = 0;

      for (const input of inputs) {
        const fingerprint = addressFingerprint(input);
        if (existing.has(fingerprint)) {
          skipped += 1;
          continue;
        }

        try {
          const address = await rpcCreateAddress(database, context, input, fingerprint);
          imported.push(address);
          existing.add(fingerprint);
        } catch (error) {
          if (isUniqueImportConflict(error)) {
            skipped += 1;
            existing.add(fingerprint);
            continue;
          }
          throw error;
        }
      }

      const addresses = await listAddresses(database, context);
      await recordAddressAudit(writer,"customer_address_legacy_import_completed", context, null, {
        imported: imported.length,
        skipped
      });

      return {
        imported: imported.length,
        skipped,
        invalid: 0,
        addresses
      };
    }
