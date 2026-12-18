import { z } from 'zod';
const text = z.string().nullable();
export const accountAddressSchema = z.object({id:z.string(),label:text,recipientName:z.string(),company:text,phone:text,line1:z.string(),line2:text,
  suburb:text,city:z.string(),region:text,postcode:z.string(),country:z.literal('NZ'),isDefaultShipping:z.boolean()});
export const addressListSchema = z.object({addresses:z.array(accountAddressSchema).max(1000)});
export const addressReplySchema = z.object({address:accountAddressSchema});
export const addressDeleteSchema = z.object({replacementDefaultAddressId:z.string().nullable().optional()});
export const addressImportSchema = addressListSchema.extend({imported:z.number().int().nonnegative(),skipped:z.number().int().nonnegative(),invalid:z.number().int().nonnegative()});
export const legacyAddressSchema = z.object({id:z.string().optional(),label:z.string().optional(),name:z.string().optional(),recipientName:z.string().optional(),
  company:text.optional(),phone:text.optional(),line1:z.string().optional(),line2:text.optional(),suburb:text.optional(),city:z.string().optional(),region:text.optional(),
  postcode:z.union([z.string(),z.number()]).optional(),country:text.optional(),isDefault:z.boolean().optional(),isDefaultShipping:z.boolean().optional()});
export type AccountAddress = z.infer<typeof accountAddressSchema>;
export type LegacyAddress = z.infer<typeof legacyAddressSchema>;
