import {createClient} from '@supabase/supabase-js';

export function createSupabaseAdminClient(){
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url&&key?createClient(url,key,{auth:{persistSession:false}}):null;
}
export function createSupabaseServerClient(){
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url&&key?createClient(url,key,{auth:{persistSession:false}}):null;
}
export function serviceDatabase(){
  const client=createSupabaseAdminClient();
  if(!client)throw new Error('Service storage is not configured.');
  return client;
}
