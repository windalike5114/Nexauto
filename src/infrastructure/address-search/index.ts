import {z} from 'zod';
import type {AddressSearchRepository} from '../../domain/address-search';
import {addyDetailsSchema, mapAddyAddress} from './mapping';

const identifier = z.number().int().positive().safe();
const searchReply = z.object({addresses: z.array(z.object({id: identifier, a: z.string().min(1).max(240)})).max(50)});

export function makeAddyRepository(key: string, secret: string, transport: typeof fetch): AddressSearchRepository {
  async function request(path: string) {
    const url = new URL(path, 'https://api-nz.addysolutions.com/');
    url.searchParams.set('secret', secret);
    const response = await transport(url.toString(), {
      headers: {accept: 'application/json', 'addy-api-key': key}, cache: 'no-store', signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error('Address provider unavailable.');
    return response.json();
  }
  return {
    async search(query) {
      const params = new URLSearchParams({s: query, max: '6', expostbox: 'true', exip: 'true'});
      const result = searchReply.parse(await request(`search?${params}`));
      return result.addresses.map(row => ({placeId: `addy:${row.id}`, formatted: row.a}));
    },
    async resolve(placeId) {
      if (!/^addy:[1-9]\d{0,14}$/.test(placeId)) return null;
      const result = addyDetailsSchema.parse(await request(`address/${placeId.slice(5)}`));
      return `addy:${result.id}` === placeId ? mapAddyAddress(result) : null;
    },
  };
}
