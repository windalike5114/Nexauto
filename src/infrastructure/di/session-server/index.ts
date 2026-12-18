import {createServerClient} from '@supabase/ssr';
import {cookies} from 'next/headers';

export async function createSessionClient(){
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY??process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!url||!key)throw new Error('Session storage is not configured.');
  const store=await cookies();
  return createServerClient(url,key,{cookies:{getAll:()=>store.getAll(),setAll(updates){
    try{for(const {name,value,options} of updates)store.set(name,value,options);}
    catch{/* Server Components are read-only; middleware persists refreshed cookies. */}
  }}});
}
