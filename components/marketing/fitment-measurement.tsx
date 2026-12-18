'use client';
import {usePathname} from 'next/navigation';
import type {VehicleContext} from '@/src/domain/vehicle';
import type {CataloguePage} from '@/src/interface/catalogue';
import {MarketingEventTracker} from './event';

export function CatalogueFitmentMeasurement({page, vehicle, category}: {
  page: CataloguePage | null; vehicle: VehicleContext | null; category: string;
}) {
  const matches = page && !page.error && vehicle ? page.items.filter(item => item.status === 'fits') : [];
  const ids = vehicle?.applicationIds ?? (vehicle?.applicationId ? [vehicle.applicationId] : []);
  const measurementKey = vehicle ? JSON.stringify([vehicle.makeId, vehicle.modelId, vehicle.year,
    [...ids].sort(), category]) : '';
  return <MarketingEventTracker measurementKey={measurementKey}
    event={matches.length ? {name: 'FitmentMatched', content_category: category,
      match_count: matches.length, content_ids: matches.map(item => item.sku)} : null}/>;
}

export function ProductFitmentMeasurement({vehicle}: {vehicle: VehicleContext}) {
  const pathname = usePathname();
  const category = pathname.startsWith('/wipers/') ? 'wipers' : pathname.startsWith('/oil-filters/') ? 'filters'
    : pathname.startsWith('/brake-pads/') ? 'brakes' : pathname.startsWith('/bulbs/') ? 'bulbs' : 'all';
  return <MarketingEventTracker key={JSON.stringify(vehicle)}
    event={{name: 'FitmentMatched', content_category: category, match_count: 1}}/>;
}
