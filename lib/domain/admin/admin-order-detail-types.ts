import type {AdminAccessContext} from './admin-access.types';

export type AdminOrderDetailRepository = {
  loadOrderDetail(orderId: string, access: AdminAccessContext): Promise<AdminOrderDetailRepositoryResult>;
};

export type AdminOrderDetailRepositoryResult = {
  order: AdminOrderDetailOrderRow | null;
  items: AdminOrderDetailItemRow[];
  vehicleSnapshots: AdminOrderDetailVehicleSnapshotRow[];
  fulfilments: AdminOrderDetailFulfilmentRow[];
  emailEvents: AdminOrderDetailEmailEventRow[];
  webhookEvents: AdminOrderDetailWebhookEventRow[];
  auditEvents: AdminOrderDetailAuditEventRow[];
  sectionErrors: AdminOrderDetailSectionError[];
};

export type AdminOrderDetailOrderRow = {
  id: string;
  orderNumber: string | null;
  legacyOrderNumber: string;
  email: string | null;
  customerName: string | null;
  customerProfileId: string | null;
  subtotal: number;
  currency: string;
  status: string;
  createdAt: string;
  updatedAt: string | null;
  stripeSessionId: string | null;
  stripePaymentIntentId: string | null;
  shippingAddress: Record<string, unknown>;
  billingAddress: Record<string, unknown>;
  itemsSnapshot: unknown;
  pricingSnapshot: unknown;
  rewardState: unknown;
};

export type AdminOrderDetailItemRow = {
  id: string;
  orderId: string;
  productId: string | null;
  variantId: string | null;
  sku: string;
  productName: string;
  attributes: Record<string, unknown>;
  qty: number;
  unitPrice: number;
  lineSubtotal: number | null;
  lineDiscount: number | null;
  lineTotal: number;
  vehicleApplicationId: string | null;
  wiperSetId: string | null;
  sourceLineKey: string | null;
  vehicleSnapshot: Record<string, unknown>;
  productSnapshot: Record<string, unknown>;
  createdAt: string | null;
};

export type AdminOrderDetailVehicleSnapshotRow = {
  id: string;
  orderId: string;
  vehicleApplicationId: string | null;
  customerVehicleId: string | null;
  make: string | null;
  model: string | null;
  year: number | null;
  startRaw: string | null;
  endRaw: string | null;
  createdAt: string | null;
};

export type AdminOrderDetailFulfilmentRow = {
  id: string;
  orderId: string;
  orderItemId: string | null;
  vehicleApplicationId: string | null;
  wiperSetId: string | null;
  driverLengthIn: number | null;
  passengerLengthIn: number | null;
  rearLengthIn: number | null;
  driverConnector: string | null;
  passengerConnector: string | null;
  rearConnector: string | null;
  connectorStatus: string;
  adminNote: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

export type AdminOrderDetailEmailEventRow = {
  id: string;
  type: string;
  recipient: string;
  subject: string | null;
  status: string;
  errorCode: string | null;
  resendEmailId: string | null;
  dedupeKey: string | null;
  orderId: string | null;
  attemptCount: number | null;
  nextRetryAt: string | null;
  lastErrorSummary: string | null;
  createdAt: string;
  sentAt: string | null;
  updatedAt: string | null;
};

export type AdminOrderDetailWebhookEventRow = {
  id: string;
  stripeEventId: string;
  eventType: string;
  status: string;
  attemptCount: number;
  firstReceivedAt: string;
  lastAttemptedAt: string | null;
  processedAt: string | null;
  relatedOrderId: string | null;
  stripeSessionId: string | null;
  stripePaymentIntentId: string | null;
  errorSummary: string | null;
  retryable: boolean;
};

export type AdminOrderDetailAuditEventRow = {
  id: string;
  eventType: string;
  entityType: string;
  entityId: string;
  actorType: string;
  actorId: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export type AdminOrderDetailSectionError = {
  section: "email" | "webhook" | "audit" | "customer";
  title: string;
  message: string;
};
