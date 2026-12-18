import {createServerClient} from '@supabase/ssr';
import {NextResponse,type NextRequest} from 'next/server';
import {sessionRefreshRequired} from '../../../domain/auth';

export async function updateSession(request:NextRequest,configuration?:{url:string;key:string;transport?:typeof fetch;timeoutMs?:number}){
  if (!sessionRefreshRequired(request.nextUrl.pathname)) return NextResponse.next({request:{headers:request.headers}});
  const url=configuration?.url??process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key=configuration?.key??process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY??process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!url||!key)throw new Error('Session storage is not configured.');
  let response=NextResponse.next({request:{headers:request.headers}});
  const controller=new AbortController();
  let accepting=true;
  const transport:typeof fetch=(input,init)=>{
    if(controller.signal.aborted) return Promise.reject(new Error('Session refresh timed out.'));
    return (configuration?.transport??fetch)(input,{...init,signal:controller.signal});
  };
  const supabase=createServerClient(url,key,{global:{fetch:transport},cookies:{
    getAll:()=>request.cookies.getAll(),
    setAll(updates,headers){
      if(!accepting)return;
      for(const {name,value} of updates)request.cookies.set(name,value);
      response=NextResponse.next({request});
      for(const {name,value,options} of updates)response.cookies.set(name,value,options);
      for(const [name,value] of Object.entries(headers))response.headers.set(name,value);
      response.headers.set('Cache-Control','private, no-cache, no-store, must-revalidate, max-age=0');
    },
  }});
  let timer:ReturnType<typeof setTimeout>|undefined;
  const deadline=new Promise<void>(resolve=>{timer=setTimeout(()=>{accepting=false;controller.abort();resolve();},configuration?.timeoutMs??3000);});
  try{await Promise.race([supabase.auth.getUser(),deadline]);}
  catch{/* Missing and stale sessions remain signed out. */}
  finally{accepting=false;clearTimeout(timer);}
  return response;
}
