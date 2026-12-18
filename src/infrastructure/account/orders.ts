import type {SupabaseClient} from '@supabase/supabase-js';
import {getOrderNumberFromSnapshot} from '@/lib/order-number';
import {normalizeClaimEmail,type AccountOrderData,type OrderOwnershipSource} from '../../domain/account';
import {parseOrderRows,parseOrderItems,parseOrderVehicles,parseOrderFulfillments,type AccountOrderRow} from './order-rows';

type OwnedOrder=AccountOrderRow&{ownershipSource:OrderOwnershipSource};
export async function readOwnedOrders(database:SupabaseClient,profileId:string,email:string):Promise<AccountOrderData[]> {
  const columns='id,subtotal,status,created_at,items_snapshot,customer_profile_id';
  const [owned,legacy]=await Promise.all([
    database.from('orders').select(columns).eq('customer_profile_id',profileId).neq('status','pending').order('created_at',{ascending:false}).limit(50),
    database.from('orders').select(columns).is('customer_profile_id',null).eq('email',normalizeClaimEmail(email))
      .in('status',['paid','refunded']).order('created_at',{ascending:false}).limit(50),
  ]);
  if(owned.error)throw owned.error;
  if(legacy.error)throw legacy.error;
  const rows=new Map<string,OwnedOrder>();
  for(const row of parseOrderRows(owned.data)){
    if(row.customer_profile_id!==profileId||row.status==='pending')throw new Error('Invalid owned order response.');
    rows.set(row.id,{...row,ownershipSource:'profile'});
  }
  for(const row of parseOrderRows(legacy.data)){
    if(row.customer_profile_id!==null||!['paid','refunded'].includes(row.status))throw new Error('Invalid legacy order response.');
    if(!rows.has(row.id))rows.set(row.id,{...row,ownershipSource:'legacy_email'});
  }
  const sorted=[...rows.values()].sort((left,right)=>Date.parse(right.created_at)-Date.parse(left.created_at));
  return hydrateOrders(database,sorted);
}

async function hydrateOrders(database:SupabaseClient,orders:OwnedOrder[]):Promise<AccountOrderData[]> {
  if(!orders.length)return [];
  const ids=orders.map(order=>order.id);
  const [itemResult,vehicleResult,fulfillmentResult]=await Promise.all([
    database.from('order_items').select('order_id,product_name,sku,qty').in('order_id',ids).order('created_at',{ascending:true}),
    database.from('order_vehicle_snapshots').select('order_id,make_snapshot,model_snapshot,year').in('order_id',ids),
    database.from('order_wiper_fulfillment').select('order_id,connector_status').in('order_id',ids),
  ]);
  if(itemResult.error)throw itemResult.error;
  if(vehicleResult.error)throw vehicleResult.error;
  if(fulfillmentResult.error)throw fulfillmentResult.error;
  const items=parseOrderItems(itemResult.data);
  const vehicles=new Map(parseOrderVehicles(vehicleResult.data).map(row=>[row.order_id,{make:row.make_snapshot,model:row.model_snapshot,year:row.year}]));
  const fulfillments=new Map(parseOrderFulfillments(fulfillmentResult.data).map(row=>[row.order_id,row.connector_status]));
  return orders.map(order=>({id:order.id,orderNumber:getOrderNumberFromSnapshot(order.items_snapshot),createdAt:order.created_at,
    paymentStatus:order.status,fulfillmentStatus:fulfillments.get(order.id)??null,vehicle:vehicles.get(order.id)??null,
    items:items.filter(item=>item.order_id===order.id).map(item=>({name:item.product_name,sku:item.sku,quantity:item.qty})),
    total:order.subtotal,ownershipSource:order.ownershipSource}));
}
