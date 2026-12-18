'use client';

import { useVehicleContext } from '@/components/vehicle-context';
import { sameVehicleContext } from '@/src/domain/vehicle';
import type { ProductVehicleView } from '@/src/interface/product-detail';
import { ProductVehicleFitment } from './product-vehicle-fitment';
import { BulbPositionLabel } from './bulb-position-label';

export function BulbVehicleFitment({ context }: { context: ProductVehicleView }) {
  const { vehicle } = useVehicleContext();
  const positions = vehicle && sameVehicleContext(vehicle, context.vehicle) && context.vehicleFitmentStatus === 'fits'
    ? context.vehiclePositions ?? [] : [];
  return <div className="mt-3 space-y-2">
    <BulbPositionLabel positions={positions}/>
    <ProductVehicleFitment checkedVehicle={context.vehicle} status={context.vehicleFitmentStatus} condition={context.vehicleFitmentCondition}/>
  </div>;
}
