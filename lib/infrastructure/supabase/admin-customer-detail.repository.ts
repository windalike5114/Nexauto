import type {SupabaseClient} from '@supabase/supabase-js';
type RepositoryDependencies={database:()=>SupabaseClient};
import type {AdminCustomerDetailAddressRow, AdminCustomerDetailClaimEventRow, AdminCustomerDetailOrderRow, AdminCustomerDetailProfileRow, AdminCustomerDetailRepository, AdminCustomerDetailVehicleRow, AdminCustomerDetailVehicleSnapshotRow} from '@/lib/domain/admin';
import { getOrderNumberFromSnapshot } from "@/lib/order-number";

import {z} from 'zod';
const CustomerProfileRowSchema:z.ZodType<CustomerProfileRow>=z.object({
"id":z.string(),
"auth_user_id":z.union([z.null(),z.string()]),
"email":z.string(),
"name":z.union([z.null(),z.string()]),
"created_at":z.string(),
"updated_at":z.string()
});
const VehicleRowRowsSchema:z.ZodType<VehicleRow[]>=z.array(z.object({
"id":z.string(),
"vehicle_catalog_application_id":z.union([z.null(),z.string()]),
"label":z.union([z.null(),z.string()]),
"make_snapshot":z.string(),
"model_snapshot":z.string(),
"year":z.number(),
"source":z.string(),
"is_default":z.union([z.null(),z.literal(false),z.literal(true)]),
"last_used_at":z.string(),
"created_at":z.string()
}));
const AddressRowRowsSchema:z.ZodType<AddressRow[]>=z.array(z.object({
"id":z.string(),
"label":z.union([z.null(),z.string()]),
"recipient_name":z.string(),
"company":z.union([z.null(),z.string()]),
"phone":z.union([z.null(),z.string()]),
"line1":z.string(),
"line2":z.union([z.null(),z.string()]),
"suburb":z.union([z.null(),z.string()]),
"city":z.string(),
"region":z.union([z.null(),z.string()]),
"postcode":z.union([z.null(),z.string()]),
"country":z.string(),
"is_default_shipping":z.boolean(),
"created_at":z.string(),
"updated_at":z.string()
}));
const ClaimEventRowRowsSchema:z.ZodType<ClaimEventRow[]>=z.array(z.object({
"id":z.string(),
"order_id":z.union([z.null(),z.string()]),
"claim_method":z.string(),
"status":z.string(),
"created_at":z.string()
}));
const OrderRowRowsSchema:z.ZodType<OrderRow[]>=z.array(z.object({
"id":z.string(),
"order_number":z.union([z.undefined(),z.null(),z.string()]).optional(),
"items_snapshot":z.unknown().optional(),
"email":z.union([z.null(),z.string()]),
"customer_name":z.union([z.null(),z.string()]),
"subtotal":z.union([z.string(),z.number()]),
"currency":z.string(),
"status":z.string(),
"created_at":z.string()
}));
const VehicleSnapshotRowRowsSchema:z.ZodType<VehicleSnapshotRow[]>=z.array(z.object({
"id":z.string(),
"order_id":z.string(),
"vehicle_catalog_application_id":z.union([z.null(),z.string()]),
"customer_vehicle_id":z.union([z.null(),z.string()]),
"make_snapshot":z.string(),
"model_snapshot":z.string(),
"year":z.number(),
"created_at":z.string()
}));
const databaseRowSchema:z.ZodType<{ code?: unknown; message?: unknown }>=z.object({
"code":z.unknown().optional(),
"message":z.unknown().optional()
});


type CustomerProfileRow = {
  id: string;
  auth_user_id: string | null;
  email: string;
  name: string | null;
  created_at: string;
  updated_at: string;
};

type OrderRow = {
  id: string;
  order_number?: string | null;
  items_snapshot?: unknown;
  email: string | null;
  customer_name: string | null;
  subtotal: string | number;
  currency: string;
  status: string;
  created_at: string;
};

type VehicleRow = {
  id: string;
  vehicle_catalog_application_id: string | null;
  label: string | null;
  make_snapshot: string;
  model_snapshot: string;
  year: number;
  source: string;
  is_default: boolean | null;
  last_used_at: string;
  created_at: string;
};

type AddressRow = {
  id: string;
  label: string | null;
  recipient_name: string;
  company: string | null;
  phone: string | null;
  line1: string;
  line2: string | null;
  suburb: string | null;
  city: string;
  region: string | null;
  postcode: string | null;
  country: string;
  is_default_shipping: boolean;
  created_at: string;
  updated_at: string;
};

type VehicleSnapshotRow = {
  id: string;
  order_id: string;
  vehicle_catalog_application_id: string | null;
  customer_vehicle_id: string | null;
  make_snapshot: string;
  model_snapshot: string;
  year: number;
  created_at: string;
};

type ClaimEventRow = {
  id: string;
  order_id: string | null;
  claim_method: string;
  status: string;
  created_at: string;
};

const orderSelect = "id,order_number,email,customer_name,subtotal,currency,status,created_at";
const legacyOrderSelect = "id,items_snapshot,email,customer_name,subtotal,currency,status,created_at";

export function createAdminCustomerDetailRepository(deps:RepositoryDependencies):AdminCustomerDetailRepository{return {loadCustomerDetail:(customerProfileId)=>repositoryLoadCustomerDetail(deps,customerProfileId)};}
async function repositoryLoadCustomerDetail(deps:RepositoryDependencies,customerProfileId:Parameters<(AdminCustomerDetailRepository)['loadCustomerDetail']>[0]):ReturnType<(AdminCustomerDetailRepository)['loadCustomerDetail']>{
      const supabase = deps.database();
      const { data: profileData, error: profileError } = await supabase
        .from("customer_profiles")
        .select("id,auth_user_id,email,name,created_at,updated_at")
        .eq("id", customerProfileId)
        .maybeSingle();

      if (profileError) throw profileError;
      if (!profileData) {
        return { profile: null, orders: [], vehicles: [], addresses: [], vehicleSnapshots: [], claimEvents: [] };
      }

      const profile = mapProfile(CustomerProfileRowSchema.parse(profileData));
      const [orders, vehiclesResult, addressesResult, claimEventsResult] = await loadCustomerResources(deps,customerProfileId,profile.email);

      if (vehiclesResult.error) throw vehiclesResult.error;
      if (addressesResult.error) throw addressesResult.error;
      if (claimEventsResult.error) throw claimEventsResult.error;

      const orderIds = orders.map((order) => order.id);
      const vehicleSnapshots = await listVehicleSnapshots(deps,orderIds);

      return {
        profile,
        orders,
        vehicles: (VehicleRowRowsSchema.parse(vehiclesResult.data ?? [])).map(mapVehicle),
        addresses: (AddressRowRowsSchema.parse(addressesResult.data ?? [])).map(mapAddress),
        vehicleSnapshots,
        claimEvents: (ClaimEventRowRowsSchema.parse(claimEventsResult.data ?? [])).map(mapClaimEvent)
      };
    }

async function loadCustomerResources(deps:RepositoryDependencies,customerProfileId:string,email:string){
  const supabase=deps.database();
  return Promise.all([
        listOrdersForProfile(deps,customerProfileId, email),
        supabase
          .from("customer_vehicles")
          .select("id,vehicle_catalog_application_id,label,make_snapshot,model_snapshot,year,source,is_default,last_used_at,created_at")
          .eq("customer_profile_id", customerProfileId)
          .order("is_default", { ascending: false })
          .order("last_used_at", { ascending: false })
          .limit(50),
        supabase
          .from("customer_addresses")
          .select("id,label,recipient_name,company,phone,line1,line2,suburb,city,region,postcode,country,is_default_shipping,created_at,updated_at")
          .eq("customer_profile_id", customerProfileId)
          .order("is_default_shipping", { ascending: false })
          .order("updated_at", { ascending: false })
          .limit(50),
        supabase
          .from("order_claim_events")
          .select("id,order_id,claim_method,status,created_at")
          .eq("customer_profile_id", customerProfileId)
          .order("created_at", { ascending: false })
          .limit(50)
      ]);

 }

async function listOrdersForProfile(deps:RepositoryDependencies,customerProfileId: string, email: string) {
  const supabase = deps.database();
  let result: { data: unknown[] | null; error: unknown } = await supabase
    .from("orders")
    .select(orderSelect)
    .or(`customer_profile_id.eq.${customerProfileId},email.eq.${email}`)
    .neq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(50);

  if (isMissingOrderNumberColumnError(result.error)) {
    result = await supabase
      .from("orders")
      .select(legacyOrderSelect)
      .or(`customer_profile_id.eq.${customerProfileId},email.eq.${email}`)
      .neq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(50);
  }

  if (result.error) throw result.error;
  return (OrderRowRowsSchema.parse(result.data ?? [])).map(mapOrder);
}

async function listVehicleSnapshots(deps:RepositoryDependencies,orderIds: string[]) {
  if (!orderIds.length) return [];
  const { data, error } = await deps.database()
    .from("order_vehicle_snapshots")
    .select("id,order_id,vehicle_catalog_application_id,customer_vehicle_id,make_snapshot,model_snapshot,year,created_at")
    .in("order_id", orderIds)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (VehicleSnapshotRowRowsSchema.parse(data ?? [])).map(mapVehicleSnapshot);
}

function mapProfile(row: CustomerProfileRow): AdminCustomerDetailProfileRow {
  return {
    id: row.id,
    authUserId: row.auth_user_id,
    email: row.email,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapOrder(row: OrderRow): AdminCustomerDetailOrderRow {
  return {
    id: row.id,
    orderNumber: row.order_number ?? getOrderNumberFromSnapshot(row.items_snapshot ?? null) ?? "Order number pending",
    email: row.email,
    customerName: row.customer_name,
    subtotal: Number(row.subtotal),
    currency: row.currency,
    status: row.status,
    createdAt: row.created_at
  };
}

function mapVehicle(row: VehicleRow): AdminCustomerDetailVehicleRow {
  return {
    id: row.id,
    applicationId: row.vehicle_catalog_application_id,
    label: row.label,
    make: row.make_snapshot,
    model: row.model_snapshot,
    year: row.year,
    source: row.source,
    isDefault: Boolean(row.is_default),
    lastUsedAt: row.last_used_at,
    createdAt: row.created_at
  };
}

function mapAddress(row: AddressRow): AdminCustomerDetailAddressRow {
  return {
    id: row.id,
    label: row.label,
    recipientName: row.recipient_name,
    company: row.company,
    phone: row.phone,
    line1: row.line1,
    line2: row.line2,
    suburb: row.suburb,
    city: row.city,
    region: row.region,
    postcode: row.postcode,
    country: row.country,
    isDefaultShipping: row.is_default_shipping,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapVehicleSnapshot(row: VehicleSnapshotRow): AdminCustomerDetailVehicleSnapshotRow {
  return {
    id: row.id,
    orderId: row.order_id,
    vehicleApplicationId: row.vehicle_catalog_application_id,
    customerVehicleId: row.customer_vehicle_id,
    make: row.make_snapshot,
    model: row.model_snapshot,
    year: row.year,
    createdAt: row.created_at
  };
}

function mapClaimEvent(row: ClaimEventRow): AdminCustomerDetailClaimEventRow {
  return {
    id: row.id,
    orderId: row.order_id,
    method: row.claim_method,
    status: row.status,
    createdAt: row.created_at
  };
}

function isMissingOrderNumberColumnError(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const candidate = databaseRowSchema.parse(error);
  return candidate.code === "42703" && typeof candidate.message === "string" && candidate.message.includes("order_number");
}
