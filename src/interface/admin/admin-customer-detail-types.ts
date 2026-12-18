import {type AdminCustomerDetailProfileRow, type AdminCustomerDetailOrderRow, type AdminCustomerDetailVehicleRow, type AdminCustomerDetailAddressRow, type AdminCustomerDetailVehicleSnapshotRow, type AdminCustomerDetailClaimEventRow} from '@/lib/domain/admin';

export type AdminCustomerDetail = {
  profile: AdminCustomerDetailProfileRow & {
    accountType: "registered" | "email_profile";
  };
  summary: {
    orderCount: number;
    totalSpent: number;
    savedVehicleCount: number;
    addressCount: number;
    claimedOrderCount: number;
    latestOrderAt: string | null;
    defaultVehicleLabel: string | null;
  };
  orders: Array<AdminCustomerDetailOrderRow & { detailUrl: string }>;
  vehicles: Array<AdminCustomerDetailVehicleRow & { displayLabel: string }>;
  addresses: AdminCustomerDetailAddressRow[];
  vehicleHistory: Array<AdminCustomerDetailVehicleSnapshotRow & { displayLabel: string; orderNumber: string | null; orderDetailUrl: string }>;
  claimEvents: AdminCustomerDetailClaimEventRow[];
};
