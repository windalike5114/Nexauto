import { knownVehicleDetail } from '../../domain/fitment';
import type { OrderVehicleApplication } from '../../domain/order-vehicle';
import { orderVehicleSnapshotSchema } from './schema';

export type OrderVehicleView = {
  key: string;
  label: string;
  versionLabel: string | null;
  selection: 'exact' | 'range' | 'legacy';
  series: string | null;
  engine: string | null;
  variant: string | null;
  body: string | null;
  fitmentRange: string | null;
  applications: OrderVehicleApplication[];
};

function firstDetail(...values: unknown[]) {
  for (const value of values) {
    const text = typeof value === 'string' || typeof value === 'number' ? knownVehicleDetail(String(value)) : '';
    if (text) return text;
  }
  return null;
}

export function readOrderVehicle(snapshot: Record<string, unknown>, attributes: Record<string, unknown>): OrderVehicleView | null {
  const parsed = orderVehicleSnapshotSchema.safeParse(snapshot.selection);
  if (!parsed.success) return legacyVehicle(snapshot, attributes);
  const vehicle = parsed.data;
  return {
    key: JSON.stringify(vehicle),
    label: `${vehicle.year} ${vehicle.make} ${vehicle.model}`,
    versionLabel: vehicle.versionLabel,
    selection: vehicle.selection,
    series: vehicle.series,
    engine: vehicle.engine,
    variant: vehicle.variant,
    body: null,
    fitmentRange: null,
    applications: vehicle.applications,
  };
}

function legacyVehicle(snapshot: Record<string, unknown>, attributes: Record<string, unknown>): OrderVehicleView | null {
  const make = firstDetail(snapshot.make, attributes.vehicle_make);
  const model = firstDetail(snapshot.model, attributes.vehicle_model);
  const year = firstDetail(snapshot.year, attributes.vehicle_year);
  const label = [year, make, model].filter(Boolean).join(' ') || firstDetail(snapshot.label, attributes.vehicle);
  if (!label) return null;
  const fields = {
    label, selection: 'legacy', versionLabel: null,
    series: firstDetail(snapshot.series, attributes.vehicle_series),
    engine: firstDetail(snapshot.engine, attributes.vehicle_engine),
    variant: firstDetail(snapshot.variant, attributes.vehicle_variant),
    body: firstDetail(snapshot.body_chassis, attributes.vehicle_body_chassis, attributes.vehicle_body),
  };
  return { ...fields, selection: 'legacy', fitmentRange: null, applications: [], key: JSON.stringify(fields) };
}
