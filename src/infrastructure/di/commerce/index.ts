import 'server-only';
import { makeCommercialRepository,makeLegacyProductReferences } from '../../commerce';
import { makeCommercialAccess,makeReadLegacyProductSku } from '../../../application/commerce';
import { createSupabaseAdminClient } from '@/src/infrastructure/di/database';
import { createCartRefreshHandler } from '../../../interface/commerce';

function database() {
  const client = createSupabaseAdminClient();
  if (!client) throw new Error('Commercial catalogue unavailable');
  return client;
}
export const commercialAccess = makeCommercialAccess(makeCommercialRepository(database));
export const cartRefreshPOST = createCartRefreshHandler(commercialAccess);
const legacyProductSku=makeReadLegacyProductSku(makeLegacyProductReferences(),commercialAccess.offers);
export async function readLegacyOilFilterSku(slug:string){
  const result=await legacyProductSku(slug);
  if(!result.ok)throw new Error('Commercial catalogue is temporarily unavailable.');
  return result.value;
}
