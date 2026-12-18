import {createSessionClient} from '../session-server';
import {makeAuthCallbackHandler} from '../../../interface/auth';
export const authCallbackGET=makeAuthCallbackHandler(async code=>{
  const supabase=await createSessionClient();
  const {error}=await supabase.auth.exchangeCodeForSession(code);
  return !error;
});
