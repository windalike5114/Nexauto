export type CommercialProduct = {
  productId: string; variantId: string; sku: string; category: 'filter' | 'brake-pad';
  name: string; price: number; stock: number; productActive: boolean; variantActive: boolean;
  visibilityStatus: 'internal' | 'public' | 'archived'; contentStatus: 'generated' | 'review' | 'approved' | 'rejected';
  commerceStatus: 'catalog_only' | 'enquiry' | 'active' | 'unavailable' | 'discontinued'; checkoutEnabled: boolean;
  attributes: Record<string, string | number | boolean>;
};
export type CommercialOffer = CommercialProduct & {
  compareAtPrice?: number | null; regularPrice?:number; discountPercent?:number;
  purchasable: boolean; reason: 'available' | 'not-published' | 'ordering-disabled' | 'out-of-stock';
  inventoryQuantity: number; maxQuantity: number;
};
export type CommercialIdentity = { skus: string[]; variantIds: string[] };
export type CommercialCartLine = { productId: string; variantId: string; qty: number; sku?: string };
export interface CommercialProductRepository { find(identity: CommercialIdentity): Promise<CommercialProduct[]> }
