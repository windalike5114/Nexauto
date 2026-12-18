import {z} from 'zod';
import type {AdminWriteCommand} from '../../domain/admin-write';
const id=z.uuid(),money=z.string().trim().min(1).transform(Number).pipe(z.number().finite().min(0).max(1000000));
const optional=z.string().trim().max(20000).nullable().transform(value=>value||null);
const priced=z.object({id,price:money,active:z.boolean()});
const details=z.preprocess(value=>{
  if(!value)return [];
  if(typeof value!=='string')return null;
  try{return JSON.parse(value);}catch{return null;}
},z.array(z.object({title:z.string().trim().min(1).max(160),body:z.string().trim().min(1).max(20000)})).max(20));
const command=z.discriminatedUnion('kind',[
  z.object({kind:z.literal('fulfilment'),id,status:z.enum(['pending','selected','packed','fulfilled','issue']),
    adminNote:optional}),
  priced.extend({kind:z.literal('variant')}),priced.extend({kind:z.literal('rear')}),
  priced.extend({kind:z.literal('wiper'),sku:z.string().regex(/^WPFP\d{4}$/),compareAtPrice:z.preprocess(value=>value===null||value===''?null:value,money.nullable())}),
  priced.extend({kind:z.literal('product'),name:z.string().trim().min(1).max(160),description:z.string().trim().max(20000).nullable().transform(value=>value??''),
    videoUrl:optional.pipe(z.url().refine(value=>/^https?:\/\//.test(value)).nullable()),detailSections:details}),
]);
const idFields={fulfilment:'fulfillmentId',variant:'variantId',wiper:'wiperSetId',rear:'rearAddonId',product:'productId'};
export function parseAdminWrite(kind:AdminWriteCommand['kind'],form:FormData):AdminWriteCommand{
  return command.parse({kind,id:form.get(idFields[kind]),price:form.get('price'),active:form.get('active')==='on',
    sku:form.get('sku'),compareAtPrice:form.get('compareAtPrice'),status:form.get('status'),
    adminNote:form.get('adminNote'),name:form.get('name'),description:form.get('description'),videoUrl:form.get('videoUrl'),detailSections:form.get('detailSections')});
}
