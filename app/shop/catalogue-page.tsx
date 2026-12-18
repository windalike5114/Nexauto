import {CatalogueBrowser} from '@/components/catalogue';
import {readCataloguePage} from '@/src/infrastructure/di/catalogue';
import {readStoredVehicleContext} from '@/src/infrastructure/di/vehicle-selection';
import {buildCataloguePage,catalogueRequestFromLocation} from '@/src/interface/catalogue';
import {isStorefrontCategoryVisible} from '@/src/domain/catalogue';
import {notFound} from 'next/navigation';

export type StorefrontParams=Record<string,string|undefined>;
export async function StorefrontCatalogPage({params}:{params:StorefrontParams}){
  if((params.category!==undefined&&typeof params.category!=='string')||!isStorefrontCategoryVisible(params.category))notFound();
  const vehicle=await readStoredVehicleContext();
  const request=catalogueRequestFromLocation(params,1,Boolean(vehicle));
  const result=await readCataloguePage(request);
  const initialPage=result.ok?result.value:buildCataloguePage([],request,vehicle,'Some catalogue data could not be loaded. Please try again.');
  return <CatalogueBrowser initialPage={initialPage}/>;
}
