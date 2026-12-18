import type { CatalogueCategory, CatalogueEntry } from './types';

const categoryPriority: Record<CatalogueCategory, number> = {
  wipers: 0, brakes: 1, filters: 2, bulbs: 3, batteries: 4, suspension: 5, all: 6,
};
const fitmentPriority = { fits: 0, conditional: 1, 'not-listed': 2, unavailable: 3 };

function vehicleScope(entry: CatalogueEntry) {
  const rank = fitmentPriority[entry.status ?? 'not-listed'];
  return rank < 2 ? 0 : rank - 1;
}

export function compareCatalogueVehiclePriority(a: CatalogueEntry, b: CatalogueEntry) {
  const aUnconfirmed=vehicleScope(a)>0,bUnconfirmed=vehicleScope(b)>0;
  return Number(aUnconfirmed)-Number(bUnconfirmed)
    || (aUnconfirmed ? Number(b.category==='bulbs')-Number(a.category==='bulbs') : 0);
}

function singleWiper(entry: CatalogueEntry) {
  return entry.category === 'wipers' && Boolean(entry.attributes.rear_length || entry.attributes.front_blade_count?.includes('1'));
}

function popularityTier(entry: CatalogueEntry) {
  if ((entry.popularity?.paidQuantity ?? 0) >= 3) return 2;
  return (entry.popularity?.visitors ?? 0) >= 20 ? 1 : 0;
}

export function compareCatalogueFeatured(a: CatalogueEntry, b: CatalogueEntry, vehicleSelected = false) {
  const priority = (vehicleSelected ? vehicleScope(a) - vehicleScope(b) : 0)
    || categoryPriority[a.category] - categoryPriority[b.category]
    || (vehicleSelected ? fitmentPriority[a.status ?? 'not-listed'] - fitmentPriority[b.status ?? 'not-listed'] : 0)
    || Number(singleWiper(a)) - Number(singleWiper(b))
    || Number(b.purchasable) - Number(a.purchasable);
  if (priority) return priority;
  const aTier = popularityTier(a), bTier = popularityTier(b);
  if (aTier !== bTier) return bTier - aTier;
  // Small samples leave price in control; established demand can promote a cheaper pack.
  if (aTier > 0) {
    const demand = (b.popularity?.paidQuantity ?? 0) - (a.popularity?.paidQuantity ?? 0)
      || (b.popularity?.visitors ?? 0) - (a.popularity?.visitors ?? 0);
    if (demand) return demand;
  }
  return b.price - a.price;
}
