import type {AdminAccessContext,AdminAccessFailureReason,AdminSessionUser} from './admin-access.types';
import type {Result} from '@/src/domain/result';

export function normalizeAdminEmail(email:string|null|undefined){return (email??'').trim().toLowerCase();}
export function parseAdminEmailAllowlist(value:string|null|undefined){return [...new Set((value??'').split(',').map(normalizeAdminEmail).filter(Boolean))];}
export function createAdminAccessContext(user:AdminSessionUser,allowlistValue:string|null|undefined):Result<AdminAccessContext,{reason:AdminAccessFailureReason}>{
  const allowlist=parseAdminEmailAllowlist(allowlistValue);
  if(!allowlist.length)return {ok:false,error:{reason:'not_configured'}};
  const email=normalizeAdminEmail(user.email),authUserId=(user.id??'').trim();
  if(!email||!authUserId)return {ok:false,error:{reason:'signed_out'}};
  if(!allowlist.includes(email))return {ok:false,error:{reason:'forbidden'}};
  return {ok:true,value:{authUserId,email,role:'admin'}};
}
