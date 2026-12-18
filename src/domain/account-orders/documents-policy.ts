import type {CustomerOrderDocuments} from './index';
type Kind='invoice'|'pdf'|'receipt';
const hosts:Record<Kind,string[]>={invoice:['invoice.stripe.com'],pdf:['pay.stripe.com','invoice.stripe.com'],receipt:['pay.stripe.com','receipt.stripe.com']};
export function stripeDocumentUrl(value:string|null|undefined,kind:Kind):string|null{
  if(!value)return null;
  try{
    const url=new URL(value);
    return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&hosts[kind].includes(url.hostname)?url.href:null;
  }catch{return null;}
}
export function emptyOrderDocuments():CustomerOrderDocuments{return {invoiceUrl:null,invoicePdfUrl:null,receiptUrl:null};}
