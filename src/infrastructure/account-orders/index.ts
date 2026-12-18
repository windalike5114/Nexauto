import type {SupabaseClient} from '@supabase/supabase-js';
import type {CustomerOrderRepository} from '../../domain/account-orders';
import {getOrderNumberFromSnapshot} from '@/lib/order-number';
import {itemRows,preparationRows,shippingLines} from './rows';
import {findOwnedOrder} from './owned-order';
export {makeCustomerOrderDocumentRepository} from './documents';
export function makeCustomerOrderRepository(database:()=>SupabaseClient):CustomerOrderRepository{
  return {async find(id,owner){
    const client=database(),order=await findOwnedOrder(client,id,owner);
    if(!order)return null;
    const [items,preparation]=await Promise.all([
      client.from('order_items').select('order_id,sku,product_name,qty,unit_price,line_total').eq('order_id',id).order('created_at'),
      client.from('order_wiper_fulfillment').select('order_id,connector_status').eq('order_id',id),
    ]);
    if(items.error)throw items.error;
    if(preparation.error)throw preparation.error;
    const lines=itemRows.parse(items.data??[]),states=preparationRows.parse(preparation.data??[]);
    if([...lines,...states].some(row=>row.order_id!==id))throw new Error('Invalid order lines.');
    return {id:order.id,orderNumber:order.order_number??getOrderNumberFromSnapshot(order.items_snapshot)??'Order processing',
      createdAt:order.created_at,paymentStatus:order.status,currency:order.currency.toUpperCase(),total:order.subtotal,
      items:lines.map(row=>({sku:row.sku,name:row.product_name,quantity:row.qty,unitPrice:row.unit_price,lineTotal:row.line_total})),
      shippingAddress:shippingLines(order.shipping_address),
      preparation:states.map(row=>row.connector_status)};
  }};
}
