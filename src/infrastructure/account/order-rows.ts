import {z} from 'zod';
const order=z.object({id:z.string().uuid(),subtotal:z.coerce.number().finite(),status:z.string(),created_at:z.string().datetime({offset:true}),
  items_snapshot:z.unknown(),customer_profile_id:z.string().uuid().nullable()});
const item=z.object({order_id:z.string().uuid(),product_name:z.string(),sku:z.string(),qty:z.number().int().positive()});
const vehicle=z.object({order_id:z.string().uuid(),make_snapshot:z.string(),model_snapshot:z.string(),year:z.number().int()});
const fulfillment=z.object({order_id:z.string().uuid(),connector_status:z.string()});
export const parseOrderRows=(data:unknown)=>z.array(order).parse(data??[]);
export const parseOrderItems=(data:unknown)=>z.array(item).parse(data??[]);
export const parseOrderVehicles=(data:unknown)=>z.array(vehicle).parse(data??[]);
export const parseOrderFulfillments=(data:unknown)=>z.array(fulfillment).parse(data??[]);
export type AccountOrderRow=z.infer<typeof order>;
