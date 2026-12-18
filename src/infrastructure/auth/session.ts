import type {SupabaseClient} from '@supabase/supabase-js';
import type {AuthSessionRepository} from '../../domain/auth';

export function makeAuthSessionRepository(database:()=>Promise<SupabaseClient>):AuthSessionRepository{
  return {async current(){
    const {data:{user},error}=await(await database()).auth.getUser();
    if(error){if(error.status===401||error.name==='AuthSessionMissingError')return null;throw error;}
    if(!user)return null;
    const name=user.user_metadata?.name;
    return {id:user.id,email:user.email??null,name:typeof name==='string'?name:null,emailVerified:Boolean(user.email_confirmed_at)};
  }};
}
