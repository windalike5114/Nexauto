export type AccountMode = 'sign-in' | 'sign-up' | 'reset-password';
export type AccountSectionId = 'dashboard' | 'orders' | 'rewards' | 'vehicles' | 'addresses' | 'settings';
export type AccountVehicle = { id: string; applicationId: string | null; label: string | null; make: string; model: string; year: number; isDefault: boolean; lastUsedAt: string };
export type AccountOrder = { id: string; orderNumber: string; orderDate: string; status: string; paymentStatus: string; fulfillmentStatus: string | null; statusDescription: string; vehicle: string | null; products: string[]; total: number };
export type AccountResponse = {
  user: { id: string; email: string };
  profile: { id: string; email: string; name: string | null };
  vehicles: AccountVehicle[];
  orders: AccountOrder[];
  rewards: { welcome: { percentOff: number; status: 'available' | 'used' | 'unavailable' } };
};
