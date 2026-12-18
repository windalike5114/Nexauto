import {isLooseUuid} from '@/lib/domain/shared';
export type FulfilmentState='pending'|'selected'|'packed'|'fulfilled'|'issue';
type Priced={id:string;price:number;active:boolean};
export type AdminWriteCommand=
  |{kind:'fulfilment';id:string;status:FulfilmentState;adminNote:string|null}
  |({kind:'variant'}&Priced)
  |({kind:'wiper';sku:string;compareAtPrice:number|null}&Priced)
  |({kind:'rear'}&Priced)
  |({kind:'product';name:string;description:string;videoUrl:string|null;detailSections:{title:string;body:string}[]}&Priced);
export type AdminWriteReceipt={productSlug?:string|null;sku?:string;orderId?:string;previousStatus?:string};
export interface AdminWriteRepository {write(command:AdminWriteCommand):Promise<AdminWriteReceipt>}
export type AdminWriteError={code:'ADMIN_WRITE_FORBIDDEN'|'ADMIN_WRITE_INVALID'|'ADMIN_WRITE_UNAVAILABLE'};
export function validAdminWrite(command:AdminWriteCommand){
  if(!isLooseUuid(command.id))return false;
  if(command.kind==='fulfilment')return ['pending','selected','packed','fulfilled','issue'].includes(command.status);
  if(!Number.isFinite(command.price)||command.price<0||command.price>1000000)return false;
  if(command.kind==='wiper')return /^WPFP\d{4}$/.test(command.sku)&&(command.compareAtPrice===null||
    Number.isFinite(command.compareAtPrice)&&command.compareAtPrice>=0&&command.compareAtPrice<=1000000);
  return command.kind!=='product'||Boolean(command.name.trim());
}
