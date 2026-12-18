import type {LoadedAdminCustomerDetail} from '@/lib/domain/admin';
import type {AdminCustomerDetail} from './admin-customer-detail-types';

export function presentAdminCustomerDetail(data:LoadedAdminCustomerDetail):AdminCustomerDetail {
  const orderNumberById = new Map(data.orders.map((order) => [order.id, order.orderNumber]));
  const defaultVehicle = data.vehicles.find((vehicle) => vehicle.isDefault) ?? null;

  return {
    profile: {
      ...data.profile,
      accountType: data.profile.authUserId ? "registered" : "email_profile"
    },
    summary: {
      orderCount: data.orders.length,
      totalSpent: roundMoney(data.orders.reduce((total, order) => total + order.subtotal, 0)),
      savedVehicleCount: data.vehicles.length,
      addressCount: data.addresses.length,
      claimedOrderCount: data.claimEvents.filter((event) => event.status === "claimed" || event.status === "success").length,
      latestOrderAt: data.orders[0]?.createdAt ?? null,
      defaultVehicleLabel: defaultVehicle ? formatVehicleLabel(defaultVehicle.year, defaultVehicle.make, defaultVehicle.model) : null
    },
    orders: data.orders.map((order) => ({
      ...order,
      detailUrl: `/admin/orders/${order.id}`
    })),
    vehicles: data.vehicles.map((vehicle) => ({
      ...vehicle,
      displayLabel: formatVehicleLabel(vehicle.year, vehicle.make, vehicle.model)
    })),
    addresses: data.addresses,
    vehicleHistory: data.vehicleSnapshots.map((vehicle) => ({
      ...vehicle,
      displayLabel: formatVehicleLabel(vehicle.year, vehicle.make, vehicle.model),
      orderNumber: orderNumberById.get(vehicle.orderId) ?? null,
      orderDetailUrl: `/admin/orders/${vehicle.orderId}`
    })),
    claimEvents: data.claimEvents
  };
}

export function formatVehicleLabel(year: number, make: string, model: string) {
  return `${year} ${make} ${model}`.replace(/\s+/g, " ").trim();
}

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}
