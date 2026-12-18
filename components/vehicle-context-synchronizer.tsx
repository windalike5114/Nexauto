"use client";

import { useEffect } from "react";
import { saveVehicleContext } from '@/src/interface/vehicle-context';
import { type VehicleContext } from '@/src/domain/vehicle';

export function VehicleContextSynchronizer({ vehicle }: { vehicle: VehicleContext }) {
  useEffect(() => {
    saveVehicleContext(vehicle);
  }, [vehicle]);

  return null;
}
