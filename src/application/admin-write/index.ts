import {validAdminWrite,type AdminWriteCommand,type AdminWriteRepository,type AdminWriteReceipt,type AdminWriteError} from '../../domain/admin-write';
import type {AuditRepository} from '../../domain/audit';
import type {AdminAccessResult} from '@/lib/domain/admin';
import type {Result} from '../../domain/result';
import type {CatalogueIndexInvalidator} from '../../domain/storefront-highlights';
type Dependencies={authorize:()=>Promise<AdminAccessResult>;repository:AdminWriteRepository;audit:AuditRepository;catalogue?:CatalogueIndexInvalidator};
export function makeAdminWrite(deps:Dependencies){
  return async(command:AdminWriteCommand):Promise<Result<AdminWriteReceipt,AdminWriteError>>=>{
    try{
      const actor=await deps.authorize();
      if(!actor.ok)return {ok:false,error:{code:'ADMIN_WRITE_FORBIDDEN'}};
      if(!validAdminWrite(command))return {ok:false,error:{code:'ADMIN_WRITE_INVALID'}};
      const receipt=await deps.repository.write(command);
      if(command.kind!=='fulfilment')await deps.catalogue?.invalidate();
      await deps.audit.write({eventType:command.kind==='fulfilment'?'admin_fulfilment_updated':'admin_product_updated',
        entityType:receipt.orderId?'order':'product',entityId:receipt.orderId??command.id,actorType:'admin',actorId:actor.value.authUserId,
        summary:command.kind==='fulfilment'?'Admin updated wiper fulfilment status and note.':'Admin updated catalogue content or pricing.',
        metadata:{kind:command.kind,recordId:command.id,previousStatus:receipt.previousStatus??null,
          nextStatus:command.kind==='fulfilment'?command.status:null}});
      return {ok:true,value:receipt};
    }catch{return {ok:false,error:{code:'ADMIN_WRITE_UNAVAILABLE'}};}
  };
}
