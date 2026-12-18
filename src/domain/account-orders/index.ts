import type {AccountOwner} from '../account';

export type CustomerOrderItem={sku:string;name:string;quantity:number;unitPrice:number;lineTotal:number};
export type CustomerOrderDetail={
  id:string;orderNumber:string;createdAt:string;paymentStatus:string;currency:string;total:number;
  items:CustomerOrderItem[];shippingAddress:string[];preparation:string[];
};
export interface CustomerOrderRepository{
  find(id:string,owner:AccountOwner):Promise<CustomerOrderDetail|null>;
}
export type CustomerOrderFailure={code:'ORDER_NOT_FOUND'|'ORDER_UNAVAILABLE'};
export type CustomerOrderPayment={orderId:string;paymentStatus:string;email:string|null;totalMinor:number;currency:string;
  sessionId:string|null;paymentIntentId:string|null;invoiceId:string|null};
export type CustomerOrderDocuments={invoiceUrl:string|null;invoicePdfUrl:string|null;receiptUrl:string|null};
export interface CustomerOrderDocumentRepository{findPayment(id:string,owner:AccountOwner):Promise<CustomerOrderPayment|null>}
export interface CustomerOrderDocumentProvider{read(payment:CustomerOrderPayment):Promise<CustomerOrderDocuments>}
export type CustomerOrderDocumentFailure={code:'ORDER_NOT_FOUND'|'ORDER_DOCUMENTS_UNAVAILABLE'};
export {stripeDocumentUrl,emptyOrderDocuments} from './documents-policy';
