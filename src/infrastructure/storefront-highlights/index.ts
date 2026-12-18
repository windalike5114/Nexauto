import type {SupabaseClient} from '@supabase/supabase-js';
import {z} from 'zod';
import {buildWiperFrontPairSku, isApprovedFrontPair} from '../../domain/storefront-read';
import type {HighlightIndex} from '../../domain/storefront-highlights';
import filters from '@/data/oil-filters/catalog.json';
import brakes from '@/data/brake-pads/catalog.json';

const length = z.union([z.number(), z.string()]).transform(Number);
const wiperRows = z.array(z.object({id: z.string(), driver_length_in: length, passenger_length_in: length}));
const variantRows = z.array(z.object({sku: z.string()}));

export function makeHighlightIndex(database: () => SupabaseClient) {
  return async (): Promise<HighlightIndex> => {
    const [wipers, variants] = await Promise.all([
      database().from('wiper_sets').select('id,driver_length_in,passenger_length_in')
        .eq('set_type', 'front_pair').eq('active', true).eq('visibility_status', 'public')
        .eq('content_status', 'approved').order('driver_length_in').order('passenger_length_in'),
      database().from('product_variants').select('sku,products!inner(active,visibility_status,category_slug)')
        .in('sku', [...filters, ...brakes].map(row => row.sku))
        .eq('products.active', true).eq('products.visibility_status', 'public')
        .in('products.category_slug', ['filter', 'brake-pad']).limit(500),
    ]);
    if (wipers.error || variants.error) throw new Error('Highlight index unavailable');
    const visible = new Set(variantRows.parse(variants.data).map(row => row.sku));
    return {
      wipers: wiperRows.parse(wipers.data)
        .filter(row => isApprovedFrontPair(row.driver_length_in, row.passenger_length_in))
        .map(row => ({id: row.id, sku: buildWiperFrontPairSku(row.driver_length_in, row.passenger_length_in)})),
      filters: filters.filter(row => visible.has(row.sku)).map(row => row.sku),
      brakes: brakes.filter(row => visible.has(row.sku)).map(row => row.sku),
    };
  };
}
