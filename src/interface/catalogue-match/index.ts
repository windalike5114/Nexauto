import type {CatalogueEntry} from '../../domain/catalogue';
import type {VehicleContext} from '../../domain/vehicle';
import type {FriendlyApplication,FitmentProduct,FitmentDecision} from '../../domain/fitment';
import {catalogueFitmentProduct} from '../fitment';
type FitmentRead=(ids:string[],products:FitmentProduct[])=>Promise<FitmentDecision[]>;
export function makeCatalogueMatcher(read:FitmentRead){
  return (entries:CatalogueEntry[],vehicle:VehicleContext,applications:FriendlyApplication[])=>matchStorefrontCatalogue(read,entries,vehicle,applications);
}
async function matchStorefrontCatalogue(fitmentAccess:FitmentRead,entries: CatalogueEntry[], vehicle: VehicleContext, applications: FriendlyApplication[]) {
  const ids = applications.map(app => app.id);
  const decisions = await fitmentAccess(ids, entries.map(catalogueFitmentProduct));
  return entries.map((entry,index) => {
    const decision = decisions[index];
    if (!decision) throw new Error('Fitment lookup unavailable');
    const { status, matchedApplicationIds } = decision;
    const members = applications.filter(app => matchedApplicationIds.includes(app.id));
    const labels = status === 'conditional' ? [...new Set(members.map(app => [app.seriesName,app.engine,app.variantName].filter(Boolean).join(' · ')))] : [];
    const condition = status === 'conditional' ? [...decision.conditions,...labels].filter(Boolean).join(' / ') : undefined;
    const href = entry.category === 'wipers' && status === 'fits' && ids.length === 1 && ids[0] ? `${entry.href}?${new URLSearchParams({applicationId:ids[0],applicationKind:'canonical',make:vehicle.make,model:vehicle.model,year:vehicle.year})}` : entry.href;
    return { ...entry,status,condition,matchedApplicationIds,href,fitmentPositions:entry.category==='bulbs'&&status==='fits'?decision.matchedPositions:undefined };
  });
}
