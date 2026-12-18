export type CheckoutPaymentSession={id:string;status:string|null;payment_status:string};
export type ReceiptPaymentSession=CheckoutPaymentSession&{customerEmail:string;customerName:string;invoiceUrl:string;amountTotal?:number|null;currency?:string|null};
export type CheckoutReceiptOrder={id:string;orderNumber:string|null;email:string|null;customerName:string|null;subtotal:number;status:string};
export type CheckoutCompletionState={paymentConfirmed:boolean;session:ReceiptPaymentSession|null;order:CheckoutReceiptOrder|null;signedIn:boolean};
export interface CheckoutCompletionRepository {
  payment(sessionId:string):Promise<ReceiptPaymentSession>;
  order(sessionId:string):Promise<CheckoutReceiptOrder|null>;
  signedIn():Promise<boolean>;
}
