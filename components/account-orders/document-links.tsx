import type {CustomerOrderDocuments} from '@/src/interface/account-orders';
export function OrderDocumentLinks({documents}:{documents:CustomerOrderDocuments}){
  const links=[{href:documents.invoiceUrl,label:'Open invoice on Stripe'},{href:documents.invoicePdfUrl,label:'Download invoice PDF'},
    {href:documents.receiptUrl,label:'Open receipt on Stripe'}].filter(link=>link.href);
  if(!links.length)return <p className="text-sm text-steel">No invoice or receipt is available from Stripe for this order.</p>;
  return <div className="flex flex-wrap gap-2">{links.map(link=>link.href?<a key={link.label} href={link.href} target="_blank" rel="noopener noreferrer"
    className="inline-flex min-h-11 items-center rounded bg-ink px-4 text-sm font-bold text-white hover:bg-black">
    {link.label}<span className="sr-only"> (opens in a new tab)</span>
  </a>:null)}</div>;
}
