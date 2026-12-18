import test from 'node:test';
import assert from 'node:assert/strict';
import { cataloguePagePolicy, siteOriginPolicy, signedCataloguePath } from '../src/domain/quota';
import { makeSiteOriginGuard } from '../src/interface/fitment';
import { createFitmentRequestGuard } from '../src/infrastructure/di/quota';
import { makeDatabaseQuotaStore, originVerification, allowQuotaOrigin, verifyProxyOrigin } from '../src/infrastructure/quota';
import { createLegacyVehicleHandler } from '../src/interface/vehicle';
import { makeVehicleCatalogLookup } from '../src/application/vehicle';
import { allowedQuota, fixtureGuard, fixtureSecret } from './helpers/quota-fixture';

test('A22: proxy proof is required on formal origins when enabled and cannot be replaced by spoofed source headers',async()=>{
  const secret='ab'.repeat(32),request=(headers:Record<string,string>={})=>new Request('https://nexautoparts.co.nz/cart',{headers});
  assert.equal(await verifyProxyOrigin(request(),undefined,false),'allow');
  for(const absent of [undefined,'','short'])assert.equal(await verifyProxyOrigin(request(),absent,true),'unavailable');
  for(const headers of [{},{'cf-ray':'a-real-looking-ray','cf-connecting-ip':'1.1.1.1'},{'x-nexauto-origin-proof':'bad'},{'x-nexauto-origin-proof':'ac'.repeat(32)}])assert.equal(await verifyProxyOrigin(request(headers),secret,true),'deny');
  assert.equal(await verifyProxyOrigin(request({'x-nexauto-origin-proof':secret}),secret,true),'allow');
});
test('A22: formal pages fail closed while exact authenticated callbacks preserve original bodies and later authentication',async()=>{
  let reads=0;const guard=makeSiteOriginGuard({production:()=>true,signedCatalogueRequest:async()=>false,verifyProxy:async()=>{reads++;return 'deny';}});
  for(const path of ['/','/cart','/checkout','/api/account','/api/checkout'])assert.equal((await guard(new Request('https://nexautoparts.co.nz'+path)))?.status,403);
  const before=reads;
  for(const [path,method] of [['/auth/callback','GET'],['/api/stripe/webhook','POST'],['/api/webhooks/resend','POST'],['/api/internal/recovery/webhooks','GET'],['/api/internal/recovery/emails','POST']]){
    const req=new Request('https://nexautoparts.co.nz'+path,{method,...(method==='POST'?{body:'original-signature-body'}:{})});assert.equal(await guard(req),null);if(method==='POST')assert.equal(await req.text(),'original-signature-body');
  }
  assert.equal(reads,before);assert.equal((await guard(new Request('https://nexautoparts.co.nz/api/stripe/webhook')))?.status,403);
  const unavailable=makeSiteOriginGuard({production:()=>true,signedCatalogueRequest:async()=>false,verifyProxy:async()=>{throw new Error('private secret error');}});
  const response=await unavailable(new Request('https://nexautoparts.co.nz/cart'));assert.equal(response?.status,503);assert.equal(response?.headers.get('retry-after'),'10');
  const accepted=makeSiteOriginGuard({production:()=>true,signedCatalogueRequest:async()=>false,verifyProxy:async()=>'allow'});assert.equal(await accepted(new Request('https://nexautoparts.co.nz/cart')),null);
});

test('A20: catalogue pages, saved selection and prefetch share one policy; checkout and callbacks remain outside quota', () => {
  for(const path of ['/shop','/parts','/brake-pads/NBP1200','/oil-filters/NOF1748','/wipers/WPFP1624','/bulbs/NBL1000','/products/item']) assert.deepEqual(cataloguePagePolicy(path,false),{catalogue:true,guarded:true});
  for(const path of ['/cart','/checkout','/checkout/success','/account','/admin','/auth/callback','/api/stripe/webhook','/_next/static/item.js']) assert.deepEqual(cataloguePagePolicy(path,true),{catalogue:false,guarded:false});
  assert.equal(cataloguePagePolicy('/contact',true).guarded,false);
  assert.equal(cataloguePagePolicy('/contact',false).guarded,false);
  assert.equal(cataloguePagePolicy('/shopping',false).guarded,false);
  for(const path of ['/parts','/brake-pads','/api/vehicles/catalog','/api/fitment/wipers/makes','/api/catalogue/page']) assert.equal(signedCataloguePath(path),true);
  for(const path of ['/api/account','/api/checkout','/cart','/api/vehicles-other']) assert.equal(signedCataloguePath(path),false);
});

test('A22: production origin policy preserves only exact callback methods and static assets', () => {
  const base={hostname:'nexauto-neon.vercel.app',pathname:'/cart',method:'GET',production:true};
  assert.equal(siteOriginPolicy(base),'canonical-redirect');
  assert.equal(siteOriginPolicy({...base,hostname:'nexautoparts.co.nz'}),'allow');
  assert.equal(siteOriginPolicy({...base,hostname:'www.nexautoparts.co.nz'}),'allow');
  assert.equal(siteOriginPolicy({...base,production:false}),'allow');
  for(const [pathname,method] of [['/auth/callback','GET'],['/api/stripe/webhook','POST'],['/api/webhooks/resend','POST'],['/api/internal/recovery/webhooks','GET'],['/api/internal/recovery/webhooks','POST'],['/api/internal/recovery/emails','POST'],['/api/internal/recovery/reconciliation','POST']]) assert.equal(siteOriginPolicy({...base,pathname,method}),'authenticated-callback');
  assert.equal(siteOriginPolicy({...base,pathname:'/api/stripe/webhook',method:'PUT'}),'deny');
  assert.equal(siteOriginPolicy({...base,pathname:'/api/internal/recovery/other',method:'POST'}),'deny');
  for(const pathname of ['/_next/static/chunk.js','/_next/image','/favicon.ico']) assert.equal(siteOriginPolicy({...base,pathname}),'public-asset');
  assert.equal(siteOriginPolicy({...base,pathname:'/_next/data/secret.json'}),'canonical-redirect');
  assert.equal(siteOriginPolicy({...base,method:'HEAD'}),'canonical-redirect');
});

test('A22: source guard redirects pages, denies data APIs and preserves success-query context without touching callback bodies', async () => {
  let validations=0;
  const guard=makeSiteOriginGuard({production:()=>true,signedCatalogueRequest:async()=>{validations++;return false;}});
  const redirect=await guard(new Request('https://default.vercel.app/checkout/success?session_id=synthetic'));
  assert.equal(redirect?.status,308);assert.equal(redirect?.headers.get('location'),'https://nexautoparts.co.nz/checkout/success?session_id=synthetic');
  assert.equal((await guard(new Request('https://default.vercel.app/api/account')))?.status,403);
  const webhook=new Request('https://default.vercel.app/api/stripe/webhook',{method:'POST',body:'raw-signed-body'});
  assert.equal(await guard(webhook),null);assert.equal(await webhook.text(),'raw-signed-body');assert.equal(validations,0);
  assert.equal(await guard(new Request('https://nexautoparts.co.nz/checkout')),null);
  assert.equal(await guard(new Request('https://default.vercel.app/_next/static/chunk.js')),null);
});

test('A19/A22: signed diagnostics stay bound to method/path/host and never exempt shared consumption', async () => {
  const request=new Request('https://default.vercel.app/api/vehicles/catalog');
  const token=await originVerification(request,fixtureSecret);
  const signed=new Request(request,{headers:{'x-nexauto-quota-verification':token}});
  const guard=makeSiteOriginGuard({production:()=>true,signedCatalogueRequest:req=>allowQuotaOrigin(req,fixtureSecret,true)});
  assert.equal(await guard(signed),null);
  assert.equal((await guard(new Request('https://another.vercel.app/api/vehicles/catalog',{headers:{'x-nexauto-quota-verification':token}})))?.status,403);
  assert.equal((await guard(new Request(request,{method:'POST',headers:{'x-nexauto-quota-verification':token}})))?.status,403);
  const broken=makeSiteOriginGuard({production:()=>true,signedCatalogueRequest:async()=>{throw new Error('secret');}});
  assert.equal((await broken(signed))?.status,403);
  let consumed=0;
  const quota=createFitmentRequestGuard({store:{consume:async()=>{consumed++;return allowedQuota;}},secret:()=>fixtureSecret,network:()=> 'synthetic',production:()=>true});
  assert.equal((await quota(signed)).response,null);assert.equal(consumed,1);
});

test('A16: all legacy navigation boundaries reject extra/duplicate/missing/encoded identifiers without repository reads', async () => {
  let reads=0;
  const makeId='mk_1234567890abcdef1234',modelId='md_1234567890abcdef1234';
  const lookup={catalog:makeVehicleCatalogLookup({makes:async()=>{reads++;return [{id:makeId,name:'Toyota'}];},models:async()=>{reads++;return [{id:modelId,name:'Corolla',aliases:[],modelIds:[modelId]}];},years:async()=>{reads++;return [2017];}})};
  for(const kind of ['makes','models','years'] as const) {
    const handler=createLegacyVehicleHandler(kind,lookup,fixtureGuard());
    for(const query of ['?all=1','?catalog=full',`?makeId=${makeId}&makeId=${makeId}`,'?makeId=%ZZ']) assert.equal((await handler(new Request(`https://shop.test/api/vehicles/${kind}${query}`))).status,400);
  }
  assert.equal(reads,0);
  assert.equal((await createLegacyVehicleHandler('makes',lookup,fixtureGuard())(new Request('https://shop.test/api/vehicles/makes'))).status,200);
  assert.equal((await createLegacyVehicleHandler('models',lookup,fixtureGuard())(new Request(`https://shop.test/api/vehicles/models?makeId=${makeId}`))).status,200);
  assert.equal((await createLegacyVehicleHandler('years',lookup,fixtureGuard())(new Request(`https://shop.test/api/vehicles/years?makeId=${makeId}&modelId=${modelId}`))).status,200);
  const malformed=createLegacyVehicleHandler('years',{catalog:async()=>({ok:true,value:{years:[NaN]}})},fixtureGuard());
  assert.equal((await malformed(new Request(`https://shop.test/?makeId=${makeId}&modelId=${modelId}`))).status,500);
});

test('A21: quota transport faults and malformed storage responses fail closed with no secret/error echo', async () => {
  const input={networkHash:'n',sessionHash:'s',vehicleHash:null,requestClass:'api' as const};
  const configuration=()=>({url:'http://isolated.invalid',secret:'fixture-only-not-a-production-key'});
  for(const transport of [async()=>new Response('private SQL detail',{status:500}),async()=>Response.json({allowed:true}),async()=>Response.json({allowed:true,reason:null,request_limit:-1}),async()=>{throw new Error('private SQL detail');}]) {
    const store=makeDatabaseQuotaStore({configuration,transport});
    const guard=createFitmentRequestGuard({store,secret:()=>fixtureSecret,network:()=> 'synthetic',production:()=>false});
    const response=(await guard(new Request('https://shop.test/api/vehicles/catalog'))).response;
    assert.ok(response);assert.equal(response.status,503);assert.equal(response.headers.get('retry-after'),'10');assert.doesNotMatch(await response.text(),/private|SQL|fixture-only/);
  }
  await assert.rejects(()=>makeDatabaseQuotaStore({configuration:()=>({})}).consume(input),/storage unavailable/);
  const valid=makeDatabaseQuotaStore({configuration,transport:async(_request,init)=>{
    assert.equal(init?.cache,'no-store'); assert.ok(init?.signal);
    return Response.json({allowed:true,reason:null,request_limit:90,remaining:89,reset_after:10,retry_after:0,vehicle_limit:24,vehicle_remaining:24,daily_vehicle_limit:80,daily_vehicle_remaining:80});
  }});
  assert.equal((await valid.consume(input)).retryAfterSeconds,1);
});
