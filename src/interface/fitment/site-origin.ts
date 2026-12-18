import { NextResponse } from 'next/server';
import { siteOriginPolicy, authenticatedCallback } from '../../domain/quota';

export function makeSiteOriginGuard(deps: { production:()=>boolean; signedCatalogueRequest:(request:Request)=>Promise<boolean>; verifyProxy?:(request:Request)=>Promise<'allow'|'deny'|'unavailable'> }) {
  return async (request: Request) => {
    const url = new URL(request.url);
    const decision = siteOriginPolicy({hostname:url.hostname,pathname:url.pathname,method:request.method,production:deps.production()});
    if (decision==='allow') {
      if(!deps.production() || !deps.verifyProxy || authenticatedCallback(url.pathname,request.method))return null;
      let verification:'allow'|'deny'|'unavailable'='unavailable';
      try{verification=await deps.verifyProxy(request);}catch{/* Fail closed without exposing configuration. */}
      if(verification==='allow')return null;
      return NextResponse.json({error:'This request could not be verified.'},{status:verification==='deny'?403:503,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',...(verification==='unavailable'?{'Retry-After':'10'}:{})}});
    }
    if (['authenticated-callback','public-asset'].includes(decision)) return null;
    if (request.headers.has('x-nexauto-quota-verification')) {
      try { if (await deps.signedCatalogueRequest(request)) return null; } catch { /* Treat missing signing configuration as an unverified origin. */ }
    }
    if (decision==='canonical-redirect' && !url.pathname.startsWith('/api/')) {
      return NextResponse.redirect(new URL(url.pathname+url.search,'https://nexautoparts.co.nz'),308);
    }
    return NextResponse.json({error:'Please use nexautoparts.co.nz for this request.'},{status:403,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
  };
}
