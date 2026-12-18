import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { FitmentRepository } from '../../domain/fitment';
const blade = z.object({ position: z.enum(['driver','passenger','rear']), length_in: z.coerce.number().positive().max(40) });
const configuration = z.object({ id: z.string().uuid(), configuration_status: z.literal('published'), wiper_configuration_blades: z.array(blade).max(3) })
  .refine(value => new Set(value.wiper_configuration_blades.map(row => row.position)).size === value.wiper_configuration_blades.length);
const connector = z.string().trim().min(1).max(120).nullable();
const wiperRow = z.object({ application_id: z.string().min(1), front_blade_count:z.union([z.literal(1),z.literal(2)]).nullish(), front_connector:connector, rear_connector:connector, wiper_configurations: z.union([configuration, z.array(configuration).max(20)]) });
const productRow = z.object({ application_id: z.string().min(1), product_variant_id: z.string().uuid(), position: z.string() });
export function mapWiperEvidence(raw: unknown) {
  return z.array(wiperRow).parse(raw).flatMap(row => {
    const configurations = Array.isArray(row.wiper_configurations) ? row.wiper_configurations : [row.wiper_configurations];
    return configurations.map(config => {
      const at = (position: string) => config.wiper_configuration_blades.find(blade => blade.position === position);
      return { applicationId: row.application_id, configurationId: config.id,
        driverLengthIn: at('driver')?.length_in ?? null, passengerLengthIn: at('passenger')?.length_in ?? null, rearLengthIn: at('rear')?.length_in ?? null,
        frontConnector: row.front_connector, rearConnector: row.rear_connector,
        ...(row.front_blade_count==null?{}:{frontBladeCount:row.front_blade_count}) };
    });
  });
}
async function pages(build: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>) {
  const rows: unknown[] = [];
  for (let from = 0; from < 100000; from += 1000) {
    const result = await build(from, from + 999);
    if (result.error) throw new Error('Fitment lookup unavailable');
    const page = z.array(z.unknown()).max(1000).parse(result.data);
    rows.push(...page); if (page.length < 1000) return rows;
  }
  throw new Error('Fitment lookup exceeds safe bounds');
}
export function makeFitmentRepository(database: () => SupabaseClient): FitmentRepository {
  function scope(ids: string[]) { if (ids.length > 500) throw new Error('Vehicle selection too broad'); return [...new Set(ids)]; }
  return {
    async products(ids) {
      if (!ids.length) return [];
      const selected = scope(ids), db = database();
      const raw = await pages((from,to) => db.from('vehicle_catalog_product_fitments').select('application_id,product_variant_id,position').in('application_id',selected)
        .eq('fitment_status','published').order('application_id').order('product_variant_id').order('position').range(from,to));
      return z.array(productRow).parse(raw).map(row => ({ applicationId: row.application_id, variantId: row.product_variant_id, position: row.position }));
    },
    async wipers(ids) {
      if (!ids.length) return [];
      const selected = scope(ids), db = database();
      return mapWiperEvidence(await pages((from,to) => db.from('vehicle_catalog_wiper_fitments')
        .select('application_id,front_blade_count,front_connector,rear_connector,wiper_configurations!inner(id,configuration_status,wiper_configuration_blades(position,length_in))').in('application_id',selected)
        .eq('fitment_status','published').eq('wiper_configurations.configuration_status','published').order('application_id').order('wiper_configuration_id').range(from,to)));
    },
  };
}
