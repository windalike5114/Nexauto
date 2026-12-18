import type {CommercialOffer} from '../commerce';
type CommercialState=Pick<CommercialOffer,'purchasable'|'reason'|'maxQuantity'|'inventoryQuantity'>;
export type AdminOrder = {
  id: string;
  orderNumber: string;
  email: string | null;
  customerName: string | null;
  subtotal: number;
  currency: string;
  status: string;
  createdAt: string;
  stripeSessionId: string | null;
  stripePaymentIntentId: string | null;
  shippingAddress: Record<string, unknown>;
  billingAddress: Record<string, unknown>;
  itemsSnapshot: unknown;
  items: AdminOrderItem[];
  vehicle: AdminVehicleSnapshot | null;
  fulfillment: AdminWiperFulfillment | null;
};
export type AdminOrderItem = {
  id: string;
  orderId: string;
  sku: string;
  productName: string;
  attributes: Record<string, unknown>;
  qty: number;
  unitPrice: number;
  lineTotal: number;
};
export type AdminVehicleSnapshot = {
  id: string;
  orderId: string;
  make: string;
  model: string;
  year: number;
};
export type AdminWiperFulfillment = {
  id: string;
  orderId: string;
  orderItemId: string | null;
  wiperSetId: string | null;
  driverLengthIn: number | null;
  passengerLengthIn: number | null;
  rearLengthIn: number | null;
  driverConnector: string | null;
  passengerConnector: string | null;
  rearConnector: string | null;
  connectorStatus: string;
  adminNote: string | null;
};
export type AdminProduct = {
  id: string;
  slug: string;
  name: string;
  category: string;
  price: number;
  description: string;
  active: boolean;
  videoUrl: string | null;
  detailSections: unknown[];
};
export type AdminVariant = {
  commercial?: CommercialState;
  id: string;
  productId: string;
  sku: string;
  price: number;
  stock: number;
  active: boolean;
  productName: string;
};
export type AdminWiperSet = {
  id: string;
  sku: string;
  name: string;
  driverLengthIn: number;
  passengerLengthIn: number | null;
  price: number;
  compareAtPrice: number | null;
  active: boolean;
};
export type AdminRearAddon = {
  id: string;
  name: string;
  rearLengthIn: number;
  price: number;
  active: boolean;
};
export type AdminProductsData = {
  variants: AdminVariant[];
  wiperSets: AdminWiperSet[];
  rearAddons: AdminRearAddon[];
};
export type AdminOverviewData = {
  orders: AdminOrder[];
  variants: AdminVariant[];
  emailEvents: AdminEmailEvent[];
  customers: AdminCustomer[];
  enquiries: AdminEnquiry[];
};
export type AdminEmailEvent = {
  id: string;
  type: string;
  recipient: string;
  subject: string | null;
  status: string;
  errorCode: string | null;
  resendEmailId: string | null;
  orderId: string | null;
  createdAt: string;
  sentAt: string | null;
  updatedAt: string;
};
export type AdminCustomer = {
  id: string;
  email: string;
  name: string | null;
  orderCount: number;
  totalSpent: number;
  joinedAt: string;
};
export type AdminEnquiry = {
  id: string;
  name: string;
  email: string;
  partOrSku: string | null;
  message: string;
  sourcePage: string | null;
  sourceUrl: string | null;
  productName: string | null;
  productSku: string | null;
  status: string;
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
};
export interface AdminDashboardRepository {
  orders():Promise<AdminOrder[]>;variants():Promise<AdminVariant[]>;catalogue():Promise<AdminProductsData>;
  content():Promise<AdminProduct[]>;emails():Promise<AdminEmailEvent[]>;customers():Promise<AdminCustomer[]>;enquiries():Promise<AdminEnquiry[]>;
}
export type AdminDashboardError={code:'ADMIN_READ_FORBIDDEN'|'ADMIN_READ_UNAVAILABLE'};
