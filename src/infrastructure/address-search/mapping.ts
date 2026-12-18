import {z} from 'zod';
import type {AddressSuggestion} from '../../domain/address-search';

const text = z.string().trim().max(160).default('');
const id = z.number().int().positive().safe();
export const addyDetailsSchema = z.object({
  id, dpid: id.nullable().default(null), linzid: id.nullable().default(null),
  number: z.union([z.string(), z.number()]).transform(String), alpha: text, street: text,
  unittype: text, unitnumber: text, floor: text, building: text, rdnumber: text,
  suburb: text, city: text, mailtown: text, region: text, postcode: z.string().regex(/^\d{4}$/),
  full: z.string().trim().max(240), paf: z.boolean(), type: text, deleted: z.boolean().default(false),
});

export function mapAddyAddress(row: z.infer<typeof addyDetailsSchema>): AddressSuggestion | null {
  if (row.deleted || !row.street || !row.number || ['postbox', 'bag', 'box'].includes(row.type.toLowerCase())) return null;
  const number = row.number.toLowerCase().endsWith(row.alpha.toLowerCase()) ? row.number : row.number + row.alpha;
  const unit = [row.unittype, row.unitnumber].filter(Boolean).join(' ');
  const ruralDelivery = row.rdnumber ? `RD ${row.rdnumber}` : '';
  const city = row.mailtown || row.city;
  if (!city) return null;
  return {placeId: `addy:${row.id}`, formatted: row.full,
    line1: `${number} ${row.street}`.trim(),
    line2: [unit, row.floor, row.building, ruralDelivery].filter(Boolean).join(', '),
    suburb: row.suburb, city, region: row.region, postcode: row.postcode,
    addy: {id: String(row.id), dpid: row.dpid === null ? null : String(row.dpid),
      linzId: row.linzid === null ? null : String(row.linzid), unit, floor: row.floor,
      building: row.building, ruralDelivery, isPostal: row.paf, type: row.type}};
}
