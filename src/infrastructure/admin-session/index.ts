import type {SupabaseClient} from '@supabase/supabase-js';
import type {AdminAccessRepository} from '@/lib/domain/admin';

export function isSignedOutSupabaseAuthError(error:unknown){
  if(!error||typeof error!=='object')return false;
  const name='name' in error&&typeof error.name==='string'?error.name.toLowerCase():'';
  const message='message' in error&&typeof error.message==='string'?error.message.toLowerCase():'';
  const code='code' in error&&typeof error.code==='string'?error.code.toLowerCase():'';
  return name.includes('authsessionmissing')||['auth session missing','session missing','jwt expired','invalid jwt','refresh token'].some(text=>message.includes(text))
    ||code==='session_not_found'||('status' in error&&error.status===401);
}
export function makeAdminSessionRepository(client:()=>Promise<SupabaseClient>,allowlist:()=>string|undefined):AdminAccessRepository {
  return {allowlist,async currentUser(){
    const {data:{user},error}=await(await client()).auth.getUser();
    if(error){if(isSignedOutSupabaseAuthError(error))return null;throw error;}
    return user?.email_confirmed_at?{id:user.id,email:user.email}:null;
  }};
}
