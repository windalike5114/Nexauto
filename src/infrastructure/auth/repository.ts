import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthRepository } from '../../domain/auth';

export function makeAuthRepository(database: () => Promise<SupabaseClient>, callbackUrl: string): AuthRepository {
  return {
    async signIn(input) {
      const { error } = await (await database()).auth.signInWithPassword(input);
      if (error) throw error;
    },
    async signUp(input) {
      const { data, error } = await (await database()).auth.signUp({ email: input.email, password: input.password,
        options: { emailRedirectTo: callbackUrl, data: input.name ? { name: input.name } : undefined } });
      if (error) throw error;
      return { signedIn: Boolean(data.session) };
    },
    async reset(email) {
      const { error } = await (await database()).auth.resetPasswordForEmail(email, { redirectTo: callbackUrl });
      if (error) throw error;
    },
    async resendConfirmation(){
      const client=await database();
      const {data:{user},error:sessionError}=await client.auth.getUser();
      if(sessionError)throw sessionError;
      if(!user?.email)throw new Error('Authentication required');
      if(user.email_confirmed_at)return;
      const {error}=await client.auth.resend({type:'signup',email:user.email,options:{emailRedirectTo:callbackUrl}});
      if(error)throw error;
    },
    async update(input) {
      const client=await database();
      const {data:{user},error:sessionError}=await client.auth.getUser();
      if(sessionError)throw sessionError;
      if(!user?.email_confirmed_at)throw new Error('Email not confirmed');
      const { error } = await client.auth.updateUser({ data: { name: input.name }, ...(input.password ? { password: input.password } : {}) });
      if (error) throw error;
    },
    async signOut() {
      const { error } = await (await database()).auth.signOut();
      if (error) throw error;
    },
  };
}
