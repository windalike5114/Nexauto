import { z } from 'zod';
export type { QuotaStore, QuotaInput, QuotaDecision } from '../../domain/quota';
const encoder=new TextEncoder();
const savedVehicle = z.object({ makeId:z.string(), modelId:z.string() });
const keys=new Map<string,Promise<CryptoKey>>();
function key(secret:string){
  const existing=keys.get(secret);
  if(existing)return existing;
  const imported=crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
  keys.set(secret,imported);
  return imported;
}
export async function quotaHash(secret:string,purpose:string,value:string){
  const signature=await crypto.subtle.sign('HMAC',await key(secret),encoder.encode(`nexauto-quota-v1:${purpose}:${value}`));
  return Array.from(new Uint8Array(signature),b=>b.toString(16).padStart(2,'0')).join('');
}
async function validSignature(secret:string,purpose:string,value:string,signature:string){
  if(!/^[a-f0-9]{64}$/.test(signature))return false;
  const bytes=Uint8Array.from(signature.match(/../g) ?? [],v=>parseInt(v,16));
  return crypto.subtle.verify('HMAC',await key(secret),bytes,encoder.encode(`nexauto-quota-v1:${purpose}:${value}`));
}
export function quotaCookieName(request:Request){return new URL(request.url).protocol==='https:'?'__Host-nexauto_fitment':'nexauto_fitment_dev';}
function cookie(request:Request,name:string){
  const field=request.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='));
  return field?.slice(name.length+1)??'';
}
export async function quotaSession(request:Request,secret:string,nowSeconds=Math.floor(Date.now()/1000)):Promise<{id:string;setCookie:string|null}>{
  const raw=cookie(request,quotaCookieName(request));
  const match=raw.match(/^([a-f0-9]{32})\.(\d{10})\.([a-f0-9]{64})$/);
  const sessionId=match?.[1],expiry=match?.[2],signature=match?.[3];
  if(sessionId && expiry && signature && Number(expiry)>nowSeconds && Number(expiry)<=nowSeconds+86460
    && await validSignature(secret,'cookie',`${sessionId}.${expiry}`,signature))return {id:sessionId,setCookie:null};
  const id=crypto.randomUUID().replaceAll('-',''),expires=nowSeconds+86400;
  const value=`${id}.${expires}.${await quotaHash(secret,'cookie',`${id}.${expires}`)}`;
  return {id,setCookie:`${quotaCookieName(request)}=${value}; Path=/; Max-Age=86400; HttpOnly; SameSite=Lax${new URL(request.url).protocol==='https:'?'; Secure':''}`};
}
export function quotaNetwork(request:Request,vercel=process.env.NODE_ENV==='production'&&process.env.VERCEL==='1'){
  if(!vercel){
    if(process.env.NODE_ENV==='production')throw new Error('Trusted network identity unavailable');
    return 'local-development';
  }
  // Vercel overwrites X-Forwarded-For at ingress on this project (no Enterprise
  // Trusted Proxy). The similarly named x-vercel-forwarded-for is absent in
  // Routing Middleware. Never accept arbitrary proxy chains or CF-Connecting-IP.
  const peer=request.headers.get('x-forwarded-for')?.trim();
  if(!peer || !/^[0-9a-f:.]{1,64}$/i.test(peer))throw new Error('Trusted network identity unavailable');
  return peer.toLowerCase();
}
export function quotaVehicle(request:Request){
  const params=new URL(request.url).searchParams;
  const valid=(s:string|null|undefined):s is string=>Boolean(s&&/^(?:(?:mk|md|ap)_[a-f0-9]{20}|[a-f0-9-]{36})$/i.test(s));
  const make=params.get('makeId'),model=params.get('modelId');
  if(new URL(request.url).pathname.startsWith('/api/')){
    if(valid(make)&&valid(model))return `model:${make.toLowerCase()}:${model.toLowerCase()}`;
  }else{
    // Storefront pages resolve the saved selection, ignoring stale URL labels.
    // Count that same identity so added query parameters cannot mask it.
    const saved=cookie(request,'nexauto_vehicle_context_v3');
    if(saved.length<=4096)try{
      const parsed=savedVehicle.safeParse(JSON.parse(decodeURIComponent(saved)));
      if(parsed.success&&valid(parsed.data.makeId)&&valid(parsed.data.modelId))return `model:${parsed.data.makeId.toLowerCase()}:${parsed.data.modelId.toLowerCase()}`;
    }catch{/* Untrusted browser data is not identity. */}
    const application=params.get('applicationId');
    if(valid(application))return `application:${application}`;
  }
  return null;
}
export async function originVerification(request:Request,secret:string,expires=Math.floor(Date.now()/1000)+180){
  const url=new URL(request.url);
  const value=`${url.host}:${request.method}:${url.pathname}${url.search}:${expires}`;
  return `${expires}.${await quotaHash(secret,'origin',value)}`;
}
export async function allowQuotaOrigin(request:Request,secret:string,production=process.env.NODE_ENV==='production'&&process.env.VERCEL_ENV==='production'){
  if(!production)return true;
  const url=new URL(request.url);
  if(['nexautoparts.co.nz','www.nexautoparts.co.nz'].includes(url.hostname))return true;
  const match=request.headers.get('x-nexauto-quota-verification')?.match(/^(\d{10})\.([a-f0-9]{64})$/);
  const now=Math.floor(Date.now()/1000);
  return Boolean(match?.[1]&&match[2]&&Number(match[1])>now&&Number(match[1])<=now+300
    &&await validSignature(secret,'origin',`${url.host}:${request.method}:${url.pathname}${url.search}:${match[1]}`,match[2]));
}
export function quotaSecret(){
  const secret=process.env.FITMENT_QUOTA_SECRET||process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!secret||secret.length<32)throw new Error('Shared quota signing is not configured');
  return secret;
}
export async function verifyProxyOrigin(request:Request,secret:string|undefined,enforce:boolean):Promise<'allow'|'deny'|'unavailable'> {
  if(!enforce)return 'allow';
  if(!secret || !/^[a-f0-9]{64}$/.test(secret))return 'unavailable';
  const proof=request.headers.get('x-nexauto-origin-proof');
  if(!proof || !/^[a-f0-9]{64}$/.test(proof))return 'deny';
  // Compare MACs through Web Crypto rather than comparing secret prefixes.
  const signature=await quotaHash(secret,'edge-origin-proof',proof);
  return await validSignature(secret,'edge-origin-proof',secret,signature)?'allow':'deny';
}
export async function trustedQuotaNetwork(request: Request, config: {secret?: string; enforce?: boolean; vercel?: boolean} = {}) {
  const enforce = config.enforce ?? process.env.CLOUDFLARE_ORIGIN_ENFORCE === '1';
  const secret = config.secret ?? process.env.CLOUDFLARE_ORIGIN_SECRET;
  if (enforce && await verifyProxyOrigin(request, secret, true) === 'allow') {
    const address = z.union([z.ipv4(), z.ipv6()]).safeParse(request.headers.get('cf-connecting-ip'));
    if (address.success) return address.data.toLowerCase();
  }
  return quotaNetwork(request, config.vercel);
}
export {FixedWindowRateLimiter} from './fixed-window';
export {makeDatabaseQuotaStore} from './storage';
