import type { VehicleApplication, VehicleContext } from '../vehicle';
import { knownVehicleDetail } from '../fitment';
import type { OrderVehicleApplication, OrderVehicleSnapshot } from './types';

function applicationSnapshot(application: VehicleApplication): OrderVehicleApplication {
  return {
    id: application.id,
    seriesId: application.seriesId,
    series: knownVehicleDetail(application.seriesName) || null,
    engineId: application.powertrainId,
    engine: knownVehicleDetail(application.engine) || null,
    variantId: application.variantId,
    variant: knownVehicleDetail(application.variantName) || null,
    body: knownVehicleDetail(application.bodyStyle) || null,
    drive: knownVehicleDetail(application.driveType) || null,
    vehicleClass: knownVehicleDetail(application.vehicleClass) || null,
  };
}

function sharedDetail(applications: OrderVehicleApplication[], key: 'series' | 'engine' | 'variant') {
  const first = applications[0]?.[key] ?? null;
  return first && applications.every(application => application[key] === first) ? first : null;
}

/** Only call with the catalogue selection resolved by the server at checkout. */
export function snapshotOrderVehicle(vehicle: VehicleContext, members: VehicleApplication[]): OrderVehicleSnapshot {
  const applications = members.map(applicationSnapshot).sort((a, b) => a.id.localeCompare(b.id));
  return {
    version: 1,
    selection: applications.length === 1 ? 'exact' : 'range',
    makeId: vehicle.makeId,
    modelId: vehicle.modelId,
    make: vehicle.make,
    model: vehicle.model,
    year: Number(vehicle.year),
    versionLabel: vehicle.versionLabel ?? null,
    applicationId: applications.length === 1 ? applications[0]?.id ?? null : null,
    series: sharedDetail(applications, 'series'),
    engine: sharedDetail(applications, 'engine'),
    variant: sharedDetail(applications, 'variant'),
    applications,
  };
}
