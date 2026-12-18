'use client';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { useVehicleContext } from '@/components/vehicle-context';

export function VehicleFinderLink({ children, className }: { children: ReactNode; className?: string }) {
  const { changeVehicle } = useVehicleContext();
  return <Link href="/#change-vehicle" className={className} onNavigate={changeVehicle}>{children}</Link>;
}
