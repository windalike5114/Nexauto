import type { AccountSectionId } from './types';
export const accountSections: Array<{ id: AccountSectionId; label: string }> = [
  { id: 'dashboard', label: 'Dashboard' }, { id: 'orders', label: 'Orders' }, { id: 'rewards', label: 'Rewards' },
  { id: 'vehicles', label: 'Saved Vehicles' }, { id: 'addresses', label: 'Addresses' }, { id: 'settings', label: 'Account Settings' },
];
export function vehicleLabel(vehicle: { make: string; model: string; year: number }) { return `${vehicle.make} ${vehicle.model} ${vehicle.year}`.trim(); }
