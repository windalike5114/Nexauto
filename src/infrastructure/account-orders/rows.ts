import {z} from 'zod';
export const orderRow=z.object({
  id:z.string().uuid(),order_number:z.string().nullable(),created_at:z.string().datetime({offset:true}),
  customer_profile_id:z.string().uuid().nullable(),email:z.string().nullable(),status:z.string(),
  subtotal:z.coerce.number().finite().nonnegative(),currency:z.string().regex(/^[a-z]{3}$/i),
  items_snapshot:z.unknown(),shipping_address:z.unknown(),
  stripe_session_id:z.string().nullable().optional().default(null),stripe_payment_intent_id:z.string().nullable().optional().default(null),
});
export const itemRows=z.array(z.object({
  order_id:z.string().uuid(),sku:z.string(),product_name:z.string(),qty:z.number().int().positive(),
  unit_price:z.coerce.number().finite().nonnegative(),line_total:z.coerce.number().finite().nonnegative(),
}));
export const preparationRows=z.array(z.object({order_id:z.string().uuid(),connector_status:z.string()}));

const address=z.object({recipientName:z.string().optional(),name:z.string().optional(),line1:z.string().optional(),
  line2:z.string().optional(),suburb:z.string().optional(),city:z.string().optional(),region:z.string().optional(),
  postcode:z.union([z.string(),z.number()]).optional(),postal_code:z.string().optional(),country:z.string().optional()});
export function shippingLines(value:unknown):string[]{
  const parsed=address.safeParse(value);
  if(!parsed.success)return [];
  const data=parsed.data;
  return [data.recipientName??data.name,data.line1,data.line2,data.suburb,
    [data.city,data.region,data.postcode??data.postal_code].filter(Boolean).join(' '),data.country]
    .flatMap(line=>typeof line==='string'&&line.trim()?[line.trim()]:[]);
}
