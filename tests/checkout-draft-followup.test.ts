import test from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {currentDraft,draftCartReferences,draftFollowupMode,type DraftReminderCandidate,type DraftFollowupRepository} from '../src/domain/checkout-draft-followup';
import {makeDraftFollowup,makeReadDraftReturn} from '../src/application/checkout-draft-followup';
import {makeDraftFollowupRepository,draftReturnHash} from '../src/infrastructure/checkout-draft-followup';
import {draftReminderMessage,draftReturnSummary,makeDraftReturnEntry,makeDraftResumePost,readDraftResumeToken,requestDraftResume} from '../src/interface/checkout-draft-followup';
import {progressInput, toProgressItem} from '../src/interface/checkout-progress';
import type {CartItem} from '../src/domain/storefront';

const now=Date.parse('2026-12-16T10:00:00Z'),draftId='11111111-1111-4111-8111-111111111111';
const token='a'.repeat(43),unsubscribeToken='22222222-2222-4222-8222-222222222222';
const reference={productId:'wiper_set',variantId:'pair',category:'wiper',vehicleSelection:JSON.stringify({makeId:'make',modelId:'model',year:'2015'})};

test('contact step saves long vehicle keys without losing the selection on resume', () => {
  const item: CartItem = {productId:'wiper_set',variantId:'pair',category:'wiper',sku:'WPFP1626',
    name:'Front pair',qty:1,price:50,attributes:{vehicle_selection:reference.vehicleSelection},lineId:'a'.repeat(301)};
  const short = 'b'.repeat(300);
  const items = [item, {...item, lineId:short}].map(toProgressItem);
  const data = progressInput.parse({email:'buyer@example.com',items,delivery:null,revision:0});
  assert.deepEqual(data.items[0].reference, reference);
  assert.equal(data.items[1].reference?.lineId, short);
  assert.equal(draftCartReferences(data.items)?.[0].attributes.vehicle_selection, reference.vehicleSelection);
  assert.equal(item.lineId?.length, 301);
  const raw = {...items[0],reference:{...reference,lineId:item.lineId}};
  assert.equal(progressInput.safeParse({...data,items:[raw]}).success, false);
});

const candidate:DraftReminderCandidate={draftId,revision:1,stage:'30m',progress:{email:'buyer@example.com',items:[{sku:'WPFP1626',name:'Untrusted label',qty:1,reference}],
  delivery:null,revision:1,updatedAt:new Date(now-31*60_000).toISOString(),expiresAt:new Date(now+86400000).toISOString(),orderId:null}};
const item:CartItem={productId:'wiper_set',variantId:'pair',category:'wiper',sku:'WPFP1626',name:'Canonical front pair',qty:1,price:53.4,attributes:{}};
const saved={draftId,progress:candidate.progress,items:[item]};
function repository(overrides:Partial<DraftFollowupRepository>={}):DraftFollowupRepository {
  return {candidates:async()=>[candidate],claim:async()=>({email:'buyer@example.com',unsubscribeToken}),active:async()=>true,
    createLink:async()=>`https://example.com/checkout/draft-return?token=${token}`,markSent:async()=>{},
    find:async()=>({draftId,progress:candidate.progress}),resume:async()=>true,unsubscribe:async()=>{},...overrides};
}
function worker(overrides:Partial<DraftFollowupRepository>={}){
  const calls:string[]=[],messages:unknown[]=[];
  const run=makeDraftFollowup({repository:repository({claim:async()=>{calls.push('claim');return {email:'buyer@example.com',unsubscribeToken};},
    createLink:async()=>{calls.push('link');return `https://example.com/checkout/draft-return?token=${token}`;},markSent:async()=>{calls.push('mark');},...overrides}),
    readCart:async refs=>{calls.push('catalogue');assert.equal(refs[0]?.price,0);return [item];},now:()=>now,
    send:async delivery=>{calls.push('send');messages.push(delivery);}});
  return {run,calls,messages};
}
test('draft reminder inactivity boundaries, expiry, conversion and mode guards fail closed',()=>{
  for(const [minutes,stage,expected] of [[29,'30m',false],[30,'30m',true],[59,'30m',true],[60,'30m',false],[60,'24h',false],[1439,'24h',false],[1440,'24h',true],[1499,'24h',true],[1500,'24h',false]] satisfies Array<[number,'30m'|'24h',boolean]>)
    assert.equal(currentDraft({...candidate,stage,progress:{...candidate.progress,updatedAt:new Date(now-minutes*60_000).toISOString()}},now),expected);
  assert.equal(currentDraft({...candidate,progress:{...candidate.progress,orderId:'order'}},now),false);
  assert.equal(currentDraft({...candidate,progress:{...candidate.progress,expiresAt:new Date(now).toISOString()}},now),false);
  const config={production:true,globalEnabled:true,globalSendEnabled:true,enabled:true,sendEnabled:true};
  assert.equal(draftFollowupMode(config,false).sendEnabled,true);
  assert.equal(draftFollowupMode(config,true).sendEnabled,false);
  for(const key of ['production','globalEnabled','globalSendEnabled','enabled','sendEnabled'])assert.equal(draftFollowupMode({...config,[key]:false},false).sendEnabled,false);
});
test('progress references preserve vehicle choice without accepting stored prices or injected ownership',()=>{
  const refs=draftCartReferences(candidate.progress.items);assert.equal(refs?.[0]?.attributes.vehicle_selection,reference.vehicleSelection);assert.equal(refs?.[0]?.price,0);
  assert.equal(draftCartReferences([]),null);assert.equal(draftCartReferences([{sku:'SKU',name:'Old draft',qty:1}]),null);
  const input={email:'buyer@example.com',items:candidate.progress.items,delivery:null,revision:0};
  assert.equal(progressInput.safeParse(input).success,true);
  for(const bad of [{...reference,price:1},{...reference,subject:'victim'},{...reference,vehicleSelection:'bad-json'}])
    assert.equal(progressInput.safeParse({...input,items:[{...candidate.progress.items[0],reference:bad}]}).success,false);
});
test('inspection refreshes current products without claiming, provisioning links or sending',async()=>{
  const w=worker();assert.deepEqual(await w.run(true),{ok:true,value:{sent:0,skipped:0,failed:0,eligible:1}});
  assert.deepEqual(w.calls,['catalogue']);assert.equal(w.messages.length,0);
});
test('delivery claims once, rechecks activity and sends canonical products with durable identity',async()=>{
  let taken=false;
  const w=worker({claim:async()=>{if(taken)return null;taken=true;return {email:'buyer@example.com',unsubscribeToken};}});
  assert.equal((await w.run(false)).ok,true);await w.run(false);assert.equal(w.messages.length,1);
  assert.deepEqual(w.messages[0],{email:'buyer@example.com',unsubscribeToken,draftId,stage:'30m',items:[item],returnUrl:`https://example.com/checkout/draft-return?token=${token}`});
});
test('a customer resuming, unsubscribing or creating an order before send suppresses the email',async()=>{
  let active=0;
  const w=worker({active:async()=>++active===1});
  assert.deepEqual(await w.run(false),{ok:true,value:{sent:0,skipped:1,failed:0,eligible:0}});
  assert.equal(w.messages.length,0);assert.deepEqual(w.calls,['catalogue','claim','link']);
  assert.equal((await worker({active:async()=>false}).run(false)).ok,true);
});
test('unsupported historical drafts and stale drafts skip; uncertain delivery is never marked sent',async()=>{
  const old=worker({candidates:async()=>[{...candidate,progress:{...candidate.progress,items:[{sku:'SKU',name:'Old',qty:1}]}}]});
  assert.deepEqual(await old.run(false),{ok:true,value:{sent:0,skipped:1,failed:0,eligible:0}});assert.equal(old.messages.length,0);
  const stale=worker({candidates:async()=>[{...candidate,progress:{...candidate.progress,updatedAt:new Date(now).toISOString()}}]});assert.equal((await stale.run(true)).ok,true);assert.equal(stale.calls.length,0);
  const failed=worker({createLink:async()=>{throw Error('private provider failure');}});
  assert.deepEqual(await failed.run(false),{ok:true,value:{sent:0,skipped:0,failed:1,eligible:0}});assert(!failed.calls.includes('mark'));
  assert.deepEqual(await worker({candidates:async()=>{throw Error('private');}}).run(true),{ok:false,error:{code:'DRAFT_FOLLOWUP_UNAVAILABLE'}});
});
test('return reads reprice from catalogue and do not fabricate expired or historical carts',async()=>{
  assert.deepEqual(draftReturnSummary(saved),{email:candidate.progress.email,revision:1,items:[item]});
  const read=makeReadDraftReturn({repository:repository(),readCart:async()=>[item]});assert.deepEqual(await read('hash'),{ok:true,value:saved});
  assert.deepEqual(await makeReadDraftReturn({repository:repository({find:async()=>null}),readCart:async()=>[item]})('hash'),{ok:true,value:null});
  assert.deepEqual(await makeReadDraftReturn({repository:repository(),readCart:async()=>{throw Error('out of stock');}})('hash'),{ok:false,error:{code:'DRAFT_FOLLOWUP_UNAVAILABLE'}});
  assert.deepEqual(await makeReadDraftReturn({repository:repository(),readCart:async()=>[]})('hash'),{ok:true,value:null});
});
const url='https://example.com/api/checkout/progress/resume';
function post(headers:Record<string,string>={},body:unknown={revision:1,replace:true}){return new Request(url,{method:'POST',headers:{'Content-Type':'application/json',Cookie:`nexauto_draft_resume=${token}`,...headers},body:JSON.stringify(body)});}
test('return entry strips secret URL and uses a private HTTP-only capability cookie',async()=>{
  const get=makeDraftReturnEntry(true),reply=await get(new Request(`https://example.com/checkout/draft-return?token=${token}`));
  assert.equal(reply.status,303);assert.equal(reply.headers.get('location'),'https://example.com/checkout/draft-resume');
  assert.match(reply.headers.get('set-cookie')??'',/HttpOnly; SameSite=Lax; Secure/);assert.match(reply.headers.get('cache-control')??'',/no-store/);
  assert.equal(readDraftResumeToken(`other=x; nexauto_draft_resume=${token}`),token);assert.equal(readDraftResumeToken(null),null);
  for(const query of ['token=bad',`token=${token}&token=${token}`,`token=${token}&extra=yes`])assert.equal((await get(new Request('https://example.com/?'+query))).status,400);
});
test('resume requires same-origin explicit replacement, current revision and the matching account',async()=>{
  let writes=0;
  const deps={identity:async()=>({subject:'owner',email:null,cookie:null}),read:async()=>({ok:true,value:saved} satisfies Awaited<ReturnType<ReturnType<typeof makeReadDraftReturn>>>),resume:async()=>{writes++;return true;}};
  const handler=makeDraftResumePost(deps);
  assert.equal((await handler(post({Origin:'https://evil.com'}))).status,403);
  assert.equal((await handler(post({},{}))).status,400);assert.equal(writes,0);
  assert.equal((await handler(post())).status,200);assert.equal(writes,1);
  assert.equal((await handler(post({},{revision:2,replace:true}))).status,409);
  assert.equal((await makeDraftResumePost({...deps,identity:async()=>({subject:'owner',email:'other@example.com',cookie:null})})(post())).status,403);
  const boot=await makeDraftResumePost({...deps,identity:async()=>({subject:null,email:null,cookie:'guest=ready; HttpOnly'})})(post());assert.equal(boot.status,428);assert.match(boot.headers.get('set-cookie')??'',/guest=ready/);
  assert.equal((await makeDraftResumePost({...deps,read:async()=>({ok:true,value:null})})(post())).status,410);
  assert.equal((await makeDraftResumePost({...deps,resume:async()=>false})(post())).status,409);
  assert.equal((await makeDraftResumePost({...deps,identity:async()=>{throw Error('private');}})(post())).status,503);
});
test('client retries cookie bootstrap once and preserves explicit errors without creating payment',async()=>{
  let calls=0;
  const transport:typeof fetch=async(_url,init)=>{calls++;assert.equal(init?.credentials,'same-origin');return calls===1?Response.json({error:'cookie'},{status:428}):Response.json({items:[item]});};
  assert.deepEqual(await requestDraftResume(1,transport),{ok:true,value:[item]});assert.equal(calls,2);
  assert.deepEqual(await requestDraftResume(1,async()=>Response.json({error:'Reload saved checkout'},{status:409})),{ok:false,error:{message:'Reload saved checkout'}});
  assert.equal((await requestDraftResume(1,async()=>{throw Error('offline');})).ok,false);
});
const config={siteUrl:'https://example.com',logo:'https://example.com/logo.svg',support:'support@example.com',orders:'orders@example.com',orderSender:'NexAutoParts <orders@example.com>',websiteSender:'',noReplySender:''};
test('draft emails have real return/unsubscribe links, escaped canonical items and current item subtotals with next-day help',()=>{
  for(const stage of ['30m','24h'] satisfies Array<'30m'|'24h'>){
    const message=draftReminderMessage({draftId,stage,email:'buyer@example.com',unsubscribeToken,items:[{...item,name:'<script>bad</script>'}],returnUrl:`https://example.com/checkout/draft-return?token=${token}`},config);
    assert.equal(message.idempotencyKey,`checkout-draft-followup/${draftId}/${stage}`);assert(!message.html.includes('<script>'));
    assert(message.html.includes('&lt;script&gt;'));assert(message.text.includes('Items subtotal: NZD'));
    assert.equal(message.text.includes('https://example.com/returns'),stage==='24h');
    assert(message.text.includes('/email/unsubscribe?token='+unsubscribeToken));assert.equal(message.orderId,undefined);
  }
});
test('repository decodes stored references and hashes return tokens before persistence',async()=>{
  const calls:{path:string;body:unknown}[]=[];
  const raw={...candidate.progress,updated_at:candidate.progress.updatedAt,expires_at:candidate.progress.expiresAt,order_id:null};
  const db=createClient('https://db.example.invalid','fixture-key',{auth:{persistSession:false},global:{fetch:async(url,init)=>{
    const path=new URL(String(url)).pathname;calls.push({path,body:init?.body?JSON.parse(String(init.body)):null});
    if(path.endsWith('checkout_draft_followup_candidates'))return Response.json([{draft_id:draftId,reminder_stage:'30m',progress:raw}]);
    if(path.endsWith('claim_checkout_draft_followup'))return Response.json([{email:'buyer@example.com',unsubscribe_token:unsubscribeToken}]);
    if(path.endsWith('checkout_draft_return_details'))return Response.json({draft_id:draftId,progress:raw});
    if(path.endsWith('checkout_draft_followup_active')||path.endsWith('resume_checkout_draft'))return Response.json(true);
    return Response.json({draft_id:draftId});
  }}});
  const repo=makeDraftFollowupRepository(()=>db,'https://example.com');
  assert.deepEqual(await repo.candidates(),[candidate]);assert.equal((await repo.claim(candidate))?.email,'buyer@example.com');assert(await repo.active(candidate));
  const link=await repo.createLink(candidate),returned=new URL(link).searchParams.get('token');assert(returned);
  const write=calls.find(row=>row.path.endsWith('checkout_draft_followup_deliveries'))?.body;assert.equal(typeof write,'object');
  assert(JSON.stringify(write).includes(draftReturnHash(returned)));assert(!JSON.stringify(write).includes(returned));
  assert.equal((await repo.find('hash'))?.draftId,draftId);assert(await repo.resume('hash','subject',1));await repo.markSent(candidate);await repo.unsubscribe(unsubscribeToken);
});
