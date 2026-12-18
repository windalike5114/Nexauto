import { Suspense } from 'react';
import { CatalogueOffers } from '@/components/catalogue';
import { campaignPercent, campaignState } from '@/src/domain/campaign';
import { readCataloguePage } from '@/src/infrastructure/di/catalogue';
import { readStoredVehicleContext } from '@/src/infrastructure/di/vehicle-selection';
import { parseCatalogueRequest } from '@/src/interface/catalogue';
import { catalogueHasDeal } from '@/src/domain/catalogue';

export function SpecialsOffers() {
  return <Suspense fallback={null}><CurrentOffers/></Suspense>;
}

async function CurrentOffers() {
  if (await readStoredVehicleContext()) return null;
  const pages = await Promise.all(['wipers','bulbs'].map(category =>
    readCataloguePage(parseCatalogueRequest({category,dealsOnly:true}))));
  const campaign = campaignState();
  const entries = pages.flatMap(result => result.ok
    ? result.value.items.filter(entry => entry.purchasable && !entry.outOfStock && catalogueHasDeal(entry)
      && (!campaign.active || campaignPercent(entry) > 0)).slice(0,4) : []);
  return <CatalogueOffers title={campaign.active ? campaign.label : 'Current deals'} entries={entries}/>;
}
