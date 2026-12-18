import type {SupabaseClient} from '@supabase/supabase-js';
import {z} from 'zod';
import type {AdminOrder,AdminOrderItem,AdminVehicleSnapshot,AdminWiperFulfillment,AdminProduct,AdminVariant,AdminWiperSet,AdminRearAddon,AdminProductsData,AdminEmailEvent,AdminCustomer,AdminEnquiry,AdminDashboardRepository} from '../../domain/admin-dashboard';
import {isManagedSku,type CommercialOffer} from '../../domain/commerce';
import {getOrderNumberFromSnapshot} from '@/lib/order-number';
type Dependencies={database:()=>SupabaseClient;offers:(skus:string[])=>Promise<CommercialOffer[]>};
const OrderRowRowsSchema:z.ZodType<OrderRow[]>=z.array(z.object({
"id":z.string(),
"email":z.union([z.null(),z.string()]),
"customer_name":z.union([z.null(),z.string()]),
"subtotal":z.union([z.string(),z.number()]),
"currency":z.string(),
"status":z.string(),
"created_at":z.string(),
"stripe_session_id":z.union([z.null(),z.string()]),
"stripe_payment_intent_id":z.union([z.null(),z.string()]),
"shipping_address":z.record(z.string(),z.unknown()).nullable().transform(value=>value??{}),
"billing_address":z.record(z.string(),z.unknown()).nullable().transform(value=>value??{}),
"items_snapshot":z.unknown()
}));

const OrderItemRowRowsSchema:z.ZodType<OrderItemRow[]>=z.array(z.object({
"id":z.string(),
"order_id":z.string(),
"sku":z.string(),
"product_name":z.string(),
"attributes":z.record(z.string(),z.unknown()),
"qty":z.number(),
"unit_price":z.union([z.string(),z.number()]),
"line_total":z.union([z.string(),z.number()])
}));

const VehicleSnapshotRowRowsSchema:z.ZodType<VehicleSnapshotRow[]>=z.array(z.object({
"id":z.string(),
"order_id":z.string(),
"make_snapshot":z.string(),
"model_snapshot":z.string(),
"year":z.number()
}));

const FulfillmentRowRowsSchema:z.ZodType<FulfillmentRow[]>=z.array(z.object({
"id":z.string(),
"order_id":z.string(),
"order_item_id":z.union([z.null(),z.string()]),
"wiper_set_id":z.union([z.null(),z.string()]),
"driver_length_in":z.union([z.null(),z.string(),z.number()]),
"passenger_length_in":z.union([z.null(),z.string(),z.number()]),
"rear_length_in":z.union([z.null(),z.string(),z.number()]),
"driver_connector":z.union([z.null(),z.string()]),
"passenger_connector":z.union([z.null(),z.string()]),
"rear_connector":z.union([z.null(),z.string()]),
"connector_status":z.string(),
"admin_note":z.union([z.null(),z.string()])
}));

const ProductRowRowsSchema:z.ZodType<ProductRow[]>=z.array(z.object({
"id":z.string(),
"slug":z.string(),
"name":z.string(),
"category_slug":z.string(),
"price":z.union([z.string(),z.number()]),
"description":z.union([z.null(),z.string()]),
"active":z.boolean(),
"video_url":z.union([z.undefined(),z.null(),z.string()]).optional(),
"detail_sections":z.union([z.undefined(),z.null(),z.array(z.unknown())]).optional()
}));

const VariantRowRowsSchema:z.ZodType<VariantRow[]>=z.array(z.object({
"id":z.string(),
"product_id":z.string(),
"sku":z.string(),
"price":z.union([z.string(),z.number()]),
"stock":z.number(),
"active":z.boolean(),
"products":z.union([z.null(),z.object({
"name":z.string()
}),z.array(z.object({
"name":z.string()
}))])
}));

const WiperSetRowRowsSchema:z.ZodType<WiperSetRow[]>=z.array(z.object({
"id":z.string(),
"sku":z.string(),
"name":z.string(),
"driver_length_in":z.union([z.string(),z.number()]),
"passenger_length_in":z.union([z.null(),z.string(),z.number()]),
"price":z.union([z.string(),z.number()]),
"compare_at_price":z.union([z.null(),z.string(),z.number()]),
"active":z.boolean()
}));

const RearAddonRowRowsSchema:z.ZodType<RearAddonRow[]>=z.array(z.object({
"id":z.string(),
"name":z.string(),
"rear_length_in":z.union([z.string(),z.number()]),
"price":z.union([z.string(),z.number()]),
"active":z.boolean()
}));

const EmailEventRowRowsSchema:z.ZodType<EmailEventRow[]>=z.array(z.object({
"id":z.string(),
"type":z.string(),
"recipient":z.string(),
"subject":z.union([z.null(),z.string()]),
"status":z.string(),
"error_code":z.union([z.null(),z.string()]),
"resend_email_id":z.union([z.null(),z.string()]),
"order_id":z.union([z.null(),z.string()]),
"created_at":z.string(),
"sent_at":z.union([z.null(),z.string()]),
"updated_at":z.string()
}));

const databaseRowSchema:z.ZodType<Array<{ email: string | null; subtotal: string | number }>>=z.array(z.object({
"email":z.union([z.null(),z.string()]),
"subtotal":z.union([z.string(),z.number()])
}));

const CustomerRowRowsSchema:z.ZodType<CustomerRow[]>=z.array(z.object({
"id":z.string(),
"email":z.string(),
"name":z.union([z.null(),z.string()]),
"created_at":z.string()
}));

const EnquiryRowRowsSchema:z.ZodType<EnquiryRow[]>=z.array(z.object({
"id":z.string(),
"name":z.string(),
"email":z.string(),
"part_or_sku":z.union([z.null(),z.string()]),
"message":z.string(),
"source_page":z.union([z.null(),z.string()]),
"source_url":z.union([z.null(),z.string()]),
"product_name":z.union([z.null(),z.string()]),
"product_sku":z.union([z.null(),z.string()]),
"status":z.string(),
"admin_note":z.union([z.null(),z.string()]),
"created_at":z.string(),
"updated_at":z.string()
}));

const databaseRowSchema2:z.ZodType<{ name: string }>=z.object({
"name":z.string()
});

type OrderRow = {
  id: string;
  email: string | null;
  customer_name: string | null;
  subtotal: string | number;
  currency: string;
  status: string;
  created_at: string;
  stripe_session_id: string | null;
  stripe_payment_intent_id: string | null;
  shipping_address: Record<string, unknown>;
  billing_address: Record<string, unknown>;
  items_snapshot: unknown;
};

type OrderItemRow = {
  id: string;
  order_id: string;
  sku: string;
  product_name: string;
  attributes: Record<string, unknown>;
  qty: number;
  unit_price: string | number;
  line_total: string | number;
};

type VehicleSnapshotRow = {
  id: string;
  order_id: string;
  make_snapshot: string;
  model_snapshot: string;
  year: number;
};

type FulfillmentRow = {
  id: string;
  order_id: string;
  order_item_id: string | null;
  wiper_set_id: string | null;
  driver_length_in: string | number | null;
  passenger_length_in: string | number | null;
  rear_length_in: string | number | null;
  driver_connector: string | null;
  passenger_connector: string | null;
  rear_connector: string | null;
  connector_status: string;
  admin_note: string | null;
};

type ProductRow = {
  id: string;
  slug: string;
  name: string;
  category_slug: string;
  price: string | number;
  description: string | null;
  active: boolean;
  video_url?: string | null;
  detail_sections?: unknown[] | null;
};

type VariantRow = {
  id: string;
  product_id: string;
  sku: string;
  price: string | number;
  stock: number;
  active: boolean;
  products: { name: string } | Array<{ name: string }> | null;
};

type WiperSetRow = {
  id: string;
  sku: string;
  name: string;
  driver_length_in: string | number;
  passenger_length_in: string | number | null;
  price: string | number;
  compare_at_price: string | number | null;
  active: boolean;
};

type RearAddonRow = {
  id: string;
  name: string;
  rear_length_in: string | number;
  price: string | number;
  active: boolean;
};

type EmailEventRow = {
  id: string;
  type: string;
  recipient: string;
  subject: string | null;
  status: string;
  error_code: string | null;
  resend_email_id: string | null;
  order_id: string | null;
  created_at: string;
  sent_at: string | null;
  updated_at: string;
};

type CustomerRow = {
  id: string;
  email: string;
  name: string | null;
  created_at: string;
};

type EnquiryRow = {
  id: string;
  name: string;
  email: string;
  part_or_sku: string | null;
  message: string;
  source_page: string | null;
  source_url: string | null;
  product_name: string | null;
  product_sku: string | null;
  status: string;
  admin_note: string | null;
  created_at: string;
  updated_at: string;
};

async function loadAdminOrdersDataInternal(deps:Dependencies) {
  const orders = await listAdminOrderRows(deps);
  const orderIds = orders.map((order) => order.id);
  const [items, vehicles, fulfillments] = await Promise.all([
    listOrderItems(deps, orderIds),
    listOrderVehicles(deps, orderIds),
    listFulfillments(deps, orderIds)
  ]);

  return mapAdminOrders(orders, items, vehicles, fulfillments);
}

async function loadAdminProductsDataInternal(deps:Dependencies): Promise<AdminProductsData> {
  const [variants, wiperSets, rearAddons] = await Promise.all([
    listAdminVariants(deps),
    listAdminWiperSets(deps),
    listAdminRearAddons(deps)
  ]);

  return { variants, wiperSets, rearAddons };
}

async function listAdminOrderRows(deps:Dependencies) {

  const supabase = deps.database();
  const { data: ordersData, error: ordersError } = await supabase
    .from("orders")
    .select("id,email,customer_name,subtotal,currency,status,created_at,stripe_session_id,stripe_payment_intent_id,shipping_address,billing_address,items_snapshot")
    .in("status", ["paid", "refunded"])
    .order("created_at", { ascending: false })
    .limit(50);

  if (ordersError) throw ordersError;

  return OrderRowRowsSchema.parse(ordersData ?? []);
}

function mapAdminOrders(
  orders: OrderRow[],
  items: AdminOrderItem[],
  vehicles: AdminVehicleSnapshot[],
  fulfillments: AdminWiperFulfillment[]
) {
  const itemsByOrder = groupBy(items, (item) => item.orderId);
  const vehicleByOrder = new Map(vehicles.map((vehicle) => [vehicle.orderId, vehicle]));
  const fulfillmentByOrder = new Map(fulfillments.map((fulfillment) => [fulfillment.orderId, fulfillment]));
  return orders.map((order): AdminOrder => ({
    id: order.id,
    orderNumber: getOrderNumberFromSnapshot(order.items_snapshot) ?? "Order number pending",
    email: order.email,
    customerName: order.customer_name,
    subtotal: Number(order.subtotal),
    currency: order.currency,
    status: order.status,
    createdAt: order.created_at,
    stripeSessionId: order.stripe_session_id,
    stripePaymentIntentId: order.stripe_payment_intent_id,
    shippingAddress: order.shipping_address ?? {},
    billingAddress: order.billing_address ?? {},
    itemsSnapshot: order.items_snapshot,
    items: itemsByOrder.get(order.id) ?? [],
    vehicle: vehicleByOrder.get(order.id) ?? null,
    fulfillment: fulfillmentByOrder.get(order.id) ?? null
  }));
}

async function listOrderItems(deps:Dependencies, orderIds: string[]) {
  if (!orderIds.length) return [];

  const supabase = deps.database();
  const { data, error } = await supabase
    .from("order_items")
    .select("id,order_id,sku,product_name,attributes,qty,unit_price,line_total")
    .in("order_id", orderIds)
    .order("created_at", { ascending: true });

  if (error) throw error;
  return (OrderItemRowRowsSchema.parse(data ?? [])).map((row): AdminOrderItem => ({
    id: row.id,
    orderId: row.order_id,
    sku: row.sku,
    productName: row.product_name,
    attributes: row.attributes ?? {},
    qty: row.qty,
    unitPrice: Number(row.unit_price),
    lineTotal: Number(row.line_total)
  }));
}

async function listOrderVehicles(deps:Dependencies, orderIds: string[]) {
  if (!orderIds.length) return [];

  const supabase = deps.database();
  const { data, error } = await supabase
    .from("order_vehicle_snapshots")
    .select("id,order_id,make_snapshot,model_snapshot,year")
    .in("order_id", orderIds);

  if (error) throw error;
  return (VehicleSnapshotRowRowsSchema.parse(data ?? [])).map((row): AdminVehicleSnapshot => ({
    id: row.id,
    orderId: row.order_id,
    make: row.make_snapshot,
    model: row.model_snapshot,
    year: row.year
  }));
}

async function listFulfillments(deps:Dependencies, orderIds: string[]) {
  if (!orderIds.length) return [];

  const supabase = deps.database();
  const { data, error } = await supabase
    .from("order_wiper_fulfillment")
    .select("id,order_id,order_item_id,wiper_set_id,driver_length_in,passenger_length_in,rear_length_in,driver_connector,passenger_connector,rear_connector,connector_status,admin_note")
    .in("order_id", orderIds);

  if (error) throw error;
  return (FulfillmentRowRowsSchema.parse(data ?? [])).map((row): AdminWiperFulfillment => ({
    id: row.id,
    orderId: row.order_id,
    orderItemId: row.order_item_id,
    wiperSetId: row.wiper_set_id,
    driverLengthIn: toNullableNumber(row.driver_length_in),
    passengerLengthIn: toNullableNumber(row.passenger_length_in),
    rearLengthIn: toNullableNumber(row.rear_length_in),
    driverConnector: row.driver_connector,
    passengerConnector: row.passenger_connector,
    rearConnector: row.rear_connector,
    connectorStatus: row.connector_status,
    adminNote: row.admin_note
  }));
}

async function listAdminProducts(deps:Dependencies) {
  const supabase = deps.database();
  const result = await supabase
    .from("products")
    .select("id,slug,name,category_slug,price,description,active,video_url,detail_sections")
    .order("created_at", { ascending: false });
  let data: unknown[] | null = result.data;
  let error = result.error;

  if (isMissingOptionalProductContentColumn(error)) {
    const fallback = await supabase
      .from("products")
      .select("id,slug,name,category_slug,price,description,active")
      .order("created_at", { ascending: false });
    data = fallback.data;
    error = fallback.error;
  }

  if (error) throw error;
  return (ProductRowRowsSchema.parse(data ?? [])).map((row): AdminProduct => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category_slug,
    price: Number(row.price),
    description: row.description ?? "",
    active: row.active,
    videoUrl: row.video_url ?? null,
    detailSections: row.detail_sections ?? []
  }));
}

async function listAdminVariants(deps:Dependencies) {
  const supabase = deps.database();
  const { data, error } = await supabase
    .from("product_variants")
    .select("id,product_id,sku,price,stock,active,products(name)")
    .order("sku");

  if (error) throw error;
  const rows=VariantRowRowsSchema.parse(data??[]);
  const commercial = await deps.offers(rows.map(row => row.sku).filter(isManagedSku));
  return rows.map((row): AdminVariant => {
    const offer = commercial.find(offer => offer.variantId === row.id);
    return {
    ...(offer ? { commercial: {purchasable:offer.purchasable,reason:offer.reason,maxQuantity:offer.maxQuantity,inventoryQuantity:offer.inventoryQuantity} } : {}),
    id: row.id,
    productId: row.product_id,
    sku: row.sku,
    price: Number(row.price),
    stock: row.stock,
    active: row.active,
    productName: getProductName(row.products) ?? row.product_id
  }; });
}

async function listAdminWiperSets(deps:Dependencies) {
  const supabase = deps.database();
  const { data, error } = await supabase
    .from("wiper_sets")
    .select("id,sku,name,driver_length_in,passenger_length_in,price,compare_at_price,active")
    .order("driver_length_in")
    .order("passenger_length_in");

  if (error) throw error;
  return (WiperSetRowRowsSchema.parse(data ?? [])).map((row): AdminWiperSet => ({
    id: row.id,
    sku: row.sku,
    name: row.name,
    driverLengthIn: Number(row.driver_length_in),
    passengerLengthIn: toNullableNumber(row.passenger_length_in),
    price: Number(row.price),
    compareAtPrice: row.compare_at_price === null ? null : Number(row.compare_at_price),
    active: row.active
  }));
}

async function listAdminRearAddons(deps:Dependencies) {
  const supabase = deps.database();
  const { data, error } = await supabase
    .from("wiper_rear_addons")
    .select("id,name,rear_length_in,price,active")
    .order("rear_length_in");

  if (error) throw error;
  return (RearAddonRowRowsSchema.parse(data ?? [])).map((row): AdminRearAddon => ({
    id: row.id,
    name: row.name,
    rearLengthIn: Number(row.rear_length_in),
    price: Number(row.price),
    active: row.active
  }));
}

async function listAdminEmailEvents(deps:Dependencies) {
  const supabase = deps.database();
  const { data, error } = await supabase
    .from("email_events")
    .select("id,type,recipient,subject,status,error_code,resend_email_id,order_id,created_at,sent_at,updated_at")
    .order("created_at", { ascending: false })
    .limit(100);

  if (isMissingEmailEventsTable(error)) return [];
  if (error) throw error;

  return (EmailEventRowRowsSchema.parse(data ?? [])).map((row): AdminEmailEvent => ({
    id: row.id,
    type: row.type,
    recipient: row.recipient,
    subject: row.subject,
    status: row.status,
    errorCode: row.error_code,
    resendEmailId: row.resend_email_id,
    orderId: row.order_id,
    createdAt: row.created_at,
    sentAt: row.sent_at,
    updatedAt: row.updated_at
  }));
}

async function listAdminCustomers(deps:Dependencies) {
  const supabase = deps.database();
  const [{ data, error }, { data: ordersData, error: ordersError }] = await Promise.all([
    supabase
    .from("customer_profiles")
    .select("id,email,name,created_at")
    .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("orders")
      .select("email,subtotal")
      .not("email", "is", null)
      .in("status", ["paid", "refunded"])
      .limit(500)
  ]);

  if (isMissingTable(error, "customer_profiles")) return [];
  if (error) throw error;
  if (ordersError) throw ordersError;

  const totalsByEmail = new Map<string, { orderCount: number; totalSpent: number }>();
  for (const order of databaseRowSchema.parse(ordersData ?? [])) {
    const email = order.email?.toLowerCase();
    if (!email) continue;
    const current = totalsByEmail.get(email) ?? { orderCount: 0, totalSpent: 0 };
    current.orderCount += 1;
    current.totalSpent += Number(order.subtotal);
    totalsByEmail.set(email, current);
  }

  return (CustomerRowRowsSchema.parse(data ?? [])).map((row): AdminCustomer => {
    const totals = totalsByEmail.get(row.email.toLowerCase()) ?? { orderCount: 0, totalSpent: 0 };
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      orderCount: totals.orderCount,
      totalSpent: totals.totalSpent,
      joinedAt: row.created_at
    };
  });
}

async function listAdminEnquiries(deps:Dependencies) {
  const supabase = deps.database();
  const { data, error } = await supabase
    .from("contact_enquiries")
    .select("id,name,email,part_or_sku,message,source_page,source_url,product_name,product_sku,status,admin_note,created_at,updated_at")
    .order("created_at", { ascending: false })
    .limit(100);

  if (isMissingTable(error, "contact_enquiries")) return [];
  if (error) throw error;

  return (EnquiryRowRowsSchema.parse(data ?? [])).map((row): AdminEnquiry => ({
    id: row.id,
    name: row.name,
    email: row.email,
    partOrSku: row.part_or_sku,
    message: row.message,
    sourcePage: row.source_page,
    sourceUrl: row.source_url,
    productName: row.product_name,
    productSku: row.product_sku,
    status: row.status,
    adminNote: row.admin_note,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }));
}

function groupBy<T>(items: T[], getKey: (item: T) => string) {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const key = getKey(item);
    map.set(key, [...(map.get(key) ?? []), item]);
  }
  return map;
}

function getProductName(value: unknown) {
  if (!value) return null;
  if (Array.isArray(value)) return getProductName(value[0]);
  if (typeof value === "object" && "name" in value) {
    return String((databaseRowSchema2.parse(value)).name);
  }
  return null;
}

function isMissingOptionalProductContentColumn(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return error.code === "42703" && (error.message?.includes("detail_sections") || error.message?.includes("video_url"));
}

function isMissingEmailEventsTable(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return error.code === "42P01" || error.message?.includes("email_events");
}

function isMissingTable(error: { code?: string; message?: string } | null, table: string) {
  if (!error) return false;
  return error.code === "42P01" || Boolean(error.message?.includes(table));
}

function toNullableNumber(value: string | number | null) {
  if (value === null) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}
export function makeAdminDashboardRepository(deps:Dependencies):AdminDashboardRepository{
  return {orders:()=>loadAdminOrdersDataInternal(deps),variants:()=>listAdminVariants(deps),catalogue:()=>loadAdminProductsDataInternal(deps),
    content:()=>listAdminProducts(deps),emails:()=>listAdminEmailEvents(deps),customers:()=>listAdminCustomers(deps),enquiries:()=>listAdminEnquiries(deps)};
}
