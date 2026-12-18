import { LandingCatalogue } from '@/components/catalogue';
import { readCataloguePage } from '@/src/infrastructure/di/catalogue';
import { readStoredVehicleContext } from '@/src/infrastructure/di/vehicle-selection';
import { buildCataloguePage, catalogueRequestFromLocation } from '@/src/interface/catalogue';
import type { StorefrontParams } from './catalogue-page';
import type { ReactNode } from 'react';

export async function VehiclePartsLanding({searchParams,discovery}: {searchParams: Promise<StorefrontParams>;discovery?: ReactNode}) {
  const [params, vehicle] = await Promise.all([searchParams, readStoredVehicleContext()]);
  const request = catalogueRequestFromLocation(params, undefined, Boolean(vehicle));
  const result = vehicle ? await readCataloguePage(request) : null;
  const initialPage = result?.ok ? result.value : buildCataloguePage([], request, vehicle,
    result ? 'Some catalogue data could not be loaded. Please try again.' : '');
  return <LandingCatalogue initialPage={initialPage} discovery={discovery}/>;
}
