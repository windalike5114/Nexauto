import {z} from 'zod';
import {stripeDocumentUrl,type CustomerOrderDetail} from '../../domain/account-orders';
export const customerOrderSchema:z.ZodType<CustomerOrderDetail>=z.object({
  id:z.string().uuid(),orderNumber:z.string(),createdAt:z.string().datetime({offset:true}),paymentStatus:z.string(),
  currency:z.string().regex(/^[A-Z]{3}$/),total:z.number().finite().nonnegative(),
  items:z.array(z.object({sku:z.string(),name:z.string(),quantity:z.number().int().positive(),
    unitPrice:z.number().finite().nonnegative(),lineTotal:z.number().finite().nonnegative()})),
  shippingAddress:z.array(z.string()),preparation:z.array(z.string()),
});
export const customerOrderDocumentsSchema=z.object({
  invoiceUrl:z.string().refine(value=>Boolean(stripeDocumentUrl(value,'invoice'))).nullable(),
  invoicePdfUrl:z.string().refine(value=>Boolean(stripeDocumentUrl(value,'pdf'))).nullable(),
  receiptUrl:z.string().refine(value=>Boolean(stripeDocumentUrl(value,'receipt'))).nullable(),
});
