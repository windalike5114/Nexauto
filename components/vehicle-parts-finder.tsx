"use client";
import { VehicleFinder } from './vehicle-finder';
import { useVehicleContext } from './vehicle-context';

export function VehiclePartsFinder({ compact = false, category }: { compact?: boolean; category?: string } = {}) {
  const { vehicle, ready, changing, selectVehicle } = useVehicleContext();
  if (!ready || vehicle || changing) return null;
  return <VehicleFinder appearance={compact?'compact':'full'} onSelect={selection=>selectVehicle(selection,category&&category!=='all'?`/parts?category=${encodeURIComponent(category)}`:'/parts')}/>;
}
