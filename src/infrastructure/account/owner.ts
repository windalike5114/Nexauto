import type {SupabaseClient} from '@supabase/supabase-js';
import type {AccountOwnerRepository,AccountProfile,AccountUser} from '../../domain/account';

export function makeAccountOwnerRepository(database:()=>Promise<SupabaseClient>,profile:(user:AccountUser)=>Promise<AccountProfile>):AccountOwnerRepository{
  return {profile,async user(){
    const {data:{user},error}=await(await database()).auth.getUser();
    if(error&&error.status&&error.status>=500)throw error;
    if(error||!user)return null;
    const name=user.user_metadata?.name??user.user_metadata?.full_name;
    return {id:user.id,email:user.email??null,emailVerified:Boolean(user.email_confirmed_at),name:typeof name==='string'?name:null,registeredAt:user.created_at};
  }};
}
