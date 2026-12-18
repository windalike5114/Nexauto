import {z} from 'zod';
import {getAuthCallbackRedirectTarget} from './schemas';
const parameters=z.object({codes:z.tuple([z.string().min(1).max(4096)]),next:z.array(z.string()).max(1)});
export function makeAuthCallbackHandler(exchange:(code:string)=>Promise<boolean>){
  return async(request:Request)=>{
    const url=new URL(request.url),parsed=parameters.safeParse({codes:url.searchParams.getAll('code'),next:url.searchParams.getAll('next')});
    let destination='/account?auth=invalid-link';
    if(parsed.success){
      try{if(await exchange(parsed.data.codes[0]))destination=getAuthCallbackRedirectTarget(parsed.data.next[0]??null);}
      catch{/* Callback failures never expose provider or session details. */}
    }
    return new Response(null,{status:307,headers:{Location:new URL(destination,url.origin).href,'Cache-Control':'private, no-store'}});
  };
}
