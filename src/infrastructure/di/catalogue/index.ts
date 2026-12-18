import 'server-only';
import { unstable_cache } from 'next/cache';
import { loadStorefrontCatalogue,matchStorefrontCatalogue } from '@/src/infrastructure/di/catalogue-data';
import { readStoredVehicleContext,resolveVehicleSelection } from '../vehicle-selection';
import { guardFitmentApiRequest } from '../quota';
import { createCataloguePageHandler,makeCataloguePageReader } from '../../../interface/catalogue';
import { makeReadCatalogue } from '../../../application/catalogue';

// Only the server snapshot is cached; checkout independently revalidates stock and prices.
const snapshot=unstable_cache(()=>loadStorefrontCatalogue(),['private-storefront-page-snapshot-v5-ranked'],{revalidate:30,tags:['storefront-catalogue']});
export const readCataloguePage=makeCataloguePageReader(makeReadCatalogue({
  entries:snapshot,vehicle:readStoredVehicleContext,
  async match(entries,vehicle){
    const resolved=await resolveVehicleSelection(vehicle);
    if(!resolved)throw new Error('Vehicle selection unavailable');
    return matchStorefrontCatalogue(entries,resolved.vehicle,resolved.applications);
  },
}));
export const cataloguePagePOST=createCataloguePageHandler({read:readCataloguePage,vehicle:readStoredVehicleContext,guard:guardFitmentApiRequest});
