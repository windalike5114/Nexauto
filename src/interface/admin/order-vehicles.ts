import type { AdminOrderDetailItemRow, AdminOrderDetailVehicleSnapshotRow } from '@/lib/domain/admin';
import { readOrderVehicle, type OrderVehicleView } from '../order-vehicle';

export function presentOrderVehicles(items: AdminOrderDetailItemRow[], vehicles: AdminOrderDetailVehicleSnapshotRow[]): OrderVehicleView[] {
  const selections = new Map<string, OrderVehicleView>();
  for (const item of items) {
    const vehicle = readOrderVehicle(item.vehicleSnapshot, item.attributes);
    if (vehicle) selections.set(vehicle.key, vehicle);
  }
  for (const vehicle of vehicles) {
    const range = [vehicle.startRaw, vehicle.endRaw].filter(Boolean).join(' - ') || null;
    const represented = items.filter(item => matchesVehicle(item, vehicle))
      .map(item => readOrderVehicle(item.vehicleSnapshot, item.attributes));
    if (represented.some(Boolean)) {
      for (const view of represented) if (view) selections.set(view.key, { ...view, fitmentRange: range });
      continue;
    }
    const view = readOrderVehicle({ make: vehicle.make, model: vehicle.model, year: vehicle.year }, {});
    if (view) selections.set(view.key, { ...view, fitmentRange: range });
  }
  return [...selections.values()];
}

function matchesVehicle(item: AdminOrderDetailItemRow, vehicle: AdminOrderDetailVehicleSnapshotRow) {
  const view = readOrderVehicle(item.vehicleSnapshot, item.attributes);
  if (view?.selection !== 'legacy' && vehicle.vehicleApplicationId && view?.applications.length) {
    return view.applications.some(application => application.id === vehicle.vehicleApplicationId);
  }
  const snapshot = item.vehicleSnapshot;
  return String(snapshot.make ?? item.attributes.vehicle_make ?? '').toLowerCase() === vehicle.make?.toLowerCase()
    && String(snapshot.model ?? item.attributes.vehicle_model ?? '').toLowerCase() === vehicle.model?.toLowerCase()
    && Number(snapshot.year ?? item.attributes.vehicle_year) === vehicle.year;
}
