import {z} from 'zod';
import type {makeSearchAddresses, makeResolveAddress} from '../../application/address-search';
import {privateJson} from '../http';

export const addyAddressSchema = z.object({id: z.string().regex(/^[1-9]\d{0,14}$/),
  dpid: z.string().nullable(), linzId: z.string().nullable(), unit: z.string().max(160),
  floor: z.string().max(160), building: z.string().max(160), ruralDelivery: z.string().max(160),
  isPostal: z.boolean(), type: z.string().max(160)});
export const addressCandidateSchema = z.object({placeId: z.string(), formatted: z.string()});
export const addressSuggestionSchema = addressCandidateSchema.extend({line1: z.string(), line2: z.string(),
  suburb: z.string(), city: z.string(), region: z.string(), postcode: z.string(), addy: addyAddressSchema});
export const addressSuggestionsReply = z.object({configured: z.boolean(), suggestions: z.array(addressCandidateSchema).max(6)});
export const addressDetailsReply = z.object({address: addressSuggestionSchema});
const querySchema = z.string().trim().max(120);
const idSchema = z.string().regex(/^addy:[1-9]\d{0,14}$/);

export function makeAddressSearchHandler(search: ReturnType<typeof makeSearchAddresses>, configured: boolean) {
  return async (request: Request) => {
    const params = new URL(request.url).searchParams;
    const query = querySchema.safeParse(params.get('q') ?? '');
    if (params.getAll('q').length > 1 || !query.success) return privateJson({configured, suggestions: []}, 400);
    if (!configured) return privateJson({configured, suggestions: []}, 503);
    const result = await search(query.data);
    return privateJson({configured, suggestions: result.ok ? result.value : []}, result.ok ? 200 : 503);
  };
}

export function makeAddressDetailsHandler(resolve: ReturnType<typeof makeResolveAddress>) {
  return async (request: Request) => {
    const params = new URL(request.url).searchParams;
    const id = idSchema.safeParse(params.get('id'));
    if (!id.success || params.getAll('id').length !== 1) return privateJson({error: 'Invalid address.'}, 400);
    const result = await resolve(id.data);
    if (result.ok) return privateJson({address: result.value});
    return privateJson({error: 'Address details unavailable. Enter the address manually or try again.'},
      result.error.code === 'ADDRESS_NOT_FOUND' ? 404 : 503);
  };
}
