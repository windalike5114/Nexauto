import {z} from 'zod';
import type {CustomerAddress} from '../../domain/account';
const row=z.object({id:z.string().uuid(),customer_profile_id:z.string().uuid(),label:z.string().nullable(),recipient_name:z.string(),company:z.string().nullable(),phone:z.string().nullable(),
  line1:z.string(),line2:z.string().nullable(),suburb:z.string().nullable(),city:z.string(),region:z.string().nullable(),postcode:z.string().nullable(),country:z.literal('NZ'),
  is_default_shipping:z.boolean(),created_at:z.string(),updated_at:z.string()});
const deletion=z.object({deleted_address_id:z.string().uuid(),replacement_default_address_id:z.string().uuid().nullable()});
export function mapAddress(value:unknown):CustomerAddress {
  const data=row.parse(value);
  return {id:data.id,customerProfileId:data.customer_profile_id,label:data.label,recipientName:data.recipient_name,company:data.company,phone:data.phone,
    line1:data.line1,line2:data.line2,suburb:data.suburb,city:data.city,region:data.region,postcode:data.postcode??'',country:data.country,
    isDefaultShipping:data.is_default_shipping,createdAt:data.created_at,updatedAt:data.updated_at};
}
export function parseAddressRows(value:unknown){return z.array(row).parse(value).map(mapAddress);}
export function parseAddressDeletion(value:unknown){return deletion.parse(Array.isArray(value)?value[0]:value);}
