import {type AdminOrderDetailItemRow, type AdminOrderDetailVehicleSnapshotRow, type AdminOrderDetailFulfilmentRow, type AdminOrderDetailEmailEventRow, type AdminOrderDetailWebhookEventRow, type AdminOrderDetailSectionError} from '@/lib/domain/admin';
import type {OrderVehicleView} from '../order-vehicle';

export type AdminOrderDetail = {
  identity: AdminOrderDetailIdentity;
  customer: AdminOrderDetailCustomer;
  payment: AdminOrderDetailPayment;
  pricing: AdminOrderDetailPricing;
  items: AdminOrderDetailItem[];
  vehicleSnapshots: AdminOrderDetailVehicleSnapshot[];
  vehicleSelections: OrderVehicleView[];
  fulfilments: AdminOrderDetailFulfilment[];
  emailEvents: AdminOrderDetailEmailEvent[];
  webhookEvents: AdminOrderDetailWebhookEvent[];
  auditTimeline: AdminOrderDetailTimelineEvent[];
  warnings: AdminOrderDetailWarning[];
  sectionErrors: AdminOrderDetailSectionError[];
};

export type AdminOrderDetailIdentity = {
  id: string;
  orderNumber: string;
  orderNumberSource: "order_number" | "legacy_fallback";
  status: string;
  createdAt: string;
  updatedAt: string | null;
};

export type AdminOrderDetailCustomer = {
  name: string | null;
  email: string | null;
  phone: string | null;
  accountType: "guest" | "account";
  customerProfileId: string | null;
  shippingAddress: Record<string, unknown>;
  billingAddress: Record<string, unknown>;
};

export type AdminOrderDetailPayment = {
  statusLabel: string;
  currency: string;
  storedTotal: number;
  stripeSessionId: string | null;
  stripePaymentIntentId: string | null;
  stripeInvoiceId: string | null;
  stripeInvoiceUrl: string | null;
  reconciliationStatus: string | null;
};

export type AdminOrderDetailPricing = {
  source: "pricing_snapshot" | "items_snapshot" | "order_items" | "legacy_unavailable";
  currency: string;
  productSubtotal: number | null;
  bundleDiscount: number;
  welcomeRewardDiscount: number;
  couponDiscount: number;
  otherDiscount: number;
  discountTotal: number;
  shipping: number;
  gstIncluded: number | null;
  grandTotal: number;
  invariant: {
    expectedGrandTotal: number | null;
    matches: boolean | null;
  };
};

export type AdminOrderDetailItem = AdminOrderDetailItemRow & {
  vehicleDetails: OrderVehicleView | null;
  productType: "front_wiper_pair" | "front_wiper_single" | "rear_wiper" | "front_and_rear_wiper" | "non_wiper" | "unknown_wiper";
  relatedVehicleSnapshotIds: string[];
  relatedFulfilmentIds: string[];
};

export type AdminOrderDetailVehicleSnapshot = AdminOrderDetailVehicleSnapshotRow & {
  label: string;
  bodyChassis: string | null;
};

export type AdminOrderDetailFulfilment = AdminOrderDetailFulfilmentRow & {
  relationship: {
    kind: "order_item" | "wiper_set" | "vehicle_application" | "legacy_order_level" | "unavailable";
    label: string;
    itemId: string | null;
  };
};

export type AdminOrderDetailEmailEvent = AdminOrderDetailEmailEventRow & {
  isStableOrderConfirmation: boolean;
  displayTimestamp: string;
};

export type AdminOrderDetailWebhookEvent = AdminOrderDetailWebhookEventRow & {
  displayTimestamp: string;
  classification: "processed" | "retryable" | "terminal" | "processing" | "received";
};

export type AdminOrderDetailWarning = {
  code:
    | "missing_fulfilment_record"
    | "missing_vehicle_snapshot"
    | "missing_wiper_set"
    | "missing_driver_length"
    | "missing_passenger_length"
    | "missing_rear_length"
    | "fulfilment_issue"
    | "pricing_snapshot_legacy"
    | "pricing_invariant_mismatch"
    | "email_failure"
    | "webhook_failure"
    | "reconciliation_warning";
  severity: "critical" | "warning" | "information";
  title: string;
  message: string;
  relatedItemId?: string;
  relatedFulfilmentId?: string;
  blocksFulfilment: boolean;
};

export type AdminOrderDetailTimelineEvent = {
  id: string;
  timestamp: string;
  category: "order" | "payment" | "email" | "webhook" | "audit";
  status: string;
  title: string;
  description: string;
  source: string;
  relatedIdentifier: string | null;
};
