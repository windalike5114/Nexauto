import test from 'node:test';
import assert from 'node:assert/strict';
import {makeSendEmail,makeRecordEmailDelivery} from '../src/application/mail';
import {makeMailWebhook} from '../src/interface/mail';
import type {EmailEventRepository,SendEmailInput} from '../src/domain/mail';
const input:SendEmailInput={type:'contact_confirmation',to:'buyer@example.invalid',from:'shop@example.invalid',
  subject:'Synthetic test',html:'<p>Synthetic</p>',text:'Synthetic'};

function fixture(){
  const events:Array<{kind:string;value:unknown}>=[];
  const repository:EmailEventRepository={create:async event=>{events.push({kind:'create',value:event});return 'event-1';},
    update:async(id,patch)=>{events.push({kind:id,value:patch});},
    updateByProviderId:async(id,patch)=>{events.push({kind:id,value:patch});}};
  return {events,repository};
}

test('mail records queued and sent events with an injected clock and delivery',async()=>{
  const {events,repository}=fixture();
  const send=makeSendEmail({events:repository,now:()=> 'synthetic-time',transport:{send:async message=>{
    assert.equal(message.subject,input.subject);return {id:'provider-1'};}}});
  assert.deepEqual(await send({...input,to:['one@example.invalid','two@example.invalid']}),{ok:true,value:{id:'provider-1'}});
  assert.deepEqual(events,[{kind:'create',value:{type:input.type,recipient:'one@example.invalid,two@example.invalid',subject:input.subject,
    orderId:undefined,customerId:undefined,status:'queued'}},
  {kind:'event-1',value:{status:'sent',resendEmailId:'provider-1',sentAt:'synthetic-time'}}]);
});

test('mail reuses claimed events and preserves provider idempotency keys',async()=>{
  const {events,repository}=fixture();
  const send=makeSendEmail({events:repository,now:()=> 'time',transport:{send:async message=>{
    assert.equal(message.idempotencyKey,'confirmation:order-1');return {id:'provider-1'};}}});
  assert.equal((await send({...input,emailEventId:'claimed-1',idempotencyKey:'confirmation:order-1'})).ok,true);
  assert.equal(events.length,1);assert.equal(events[0]?.kind,'claimed-1');
});

test('missing providers and delivery failures return typed failures without provider secrets',async()=>{
  const {events,repository}=fixture();
  const deps={events:repository,now:()=> 'time'};
  assert.deepEqual(await makeSendEmail({...deps,transport:null})(input),{ok:false,error:{code:'MAIL_UNAVAILABLE'}});
  const send=makeSendEmail({...deps,transport:{send:async()=>{throw Error('private transport details');}}});
  assert.deepEqual(await send(input),{ok:false,error:{code:'MAIL_DELIVERY_FAILED'}});
  assert.equal(JSON.stringify(events).includes('private transport details'),false);
});

test('optional event logging failures do not retry an already completed provider send',async()=>{
  let sends=0;
  const repository:EmailEventRepository={create:async()=>{throw Error('unavailable');},
    update:async()=>{throw Error('unavailable');},updateByProviderId:async()=>{throw Error('unavailable');}};
  const send=makeSendEmail({events:repository,now:()=> 'time',transport:{send:async()=>{sends++;return {id:'provider-1'};}}});
  assert.equal((await send(input)).ok,true);
  assert.equal((await send({...input,emailEventId:'existing'})).ok,true);assert.equal(sends,2);
  assert.deepEqual(await makeRecordEmailDelivery(repository)('provider-1',{status:'delivered'}),{ok:false,error:{code:'MAIL_EVENT_FAILED'}});
});

test('mail webhook verifies the exact body before interpreting event data',async()=>{
  const {events,repository}=fixture();let verified='';
  const payload={type:'email.delivered',data:{email_id:'provider-1'}};
  const body=JSON.stringify(payload);
  const handler=makeMailWebhook({configured:()=>true,record:makeRecordEmailDelivery(repository),verify:(raw,headers)=>{
    assert.equal(headers['svix-id'],'message-1');verified=raw;return JSON.parse(raw);}});
  const response=await handler(new Request('https://shop.test/webhook',{method:'POST',body,headers:{'svix-id':'message-1'}}));
  assert.equal(response.status,200);assert.equal(verified,body);
  assert.deepEqual(events,[{kind:'provider-1',value:{status:'delivered',errorCode:null}}]);
});

test('mail webhook refuses malformed bodies and signatures without recording an event',async()=>{
  let writes=0;
  for(const verify of [()=>{throw Error('invalid signature');},()=>({type:'email.delivered',data:{email_id:3}})]){
    const handler=makeMailWebhook({configured:()=>true,verify,record:async()=>{writes++;return {ok:true,value:undefined};}});
    assert.equal((await handler(new Request('https://shop.test/webhook',{method:'POST',body:'synthetic'}))).status,400);
  }
  assert.equal(writes,0);
});

test('mail webhook requests provider retry when lifecycle storage fails',async()=>{
  const handler=makeMailWebhook({configured:()=>true,verify:()=>({type:'email.bounced',data:{id:'provider-1',error:{name:'bounce'}}}),
    record:async(id,patch)=>{assert.equal(id,'provider-1');assert.equal(patch.errorCode,'bounce');return {ok:false,error:{code:'MAIL_EVENT_FAILED'}};}});
  assert.equal((await handler(new Request('https://shop.test/webhook',{method:'POST',body:'signed'}))).status,503);
});

test('unconfigured and oversized mail webhooks do not reach signature verification',async()=>{
  let verified=0;
  const deps={verify:()=>{verified++;return null;},record:makeRecordEmailDelivery(fixture().repository)};
  assert.equal((await makeMailWebhook({...deps,configured:()=>false})(new Request('https://shop.test/webhook',{method:'POST',body:'x'}))).status,503);
  assert.equal((await makeMailWebhook({...deps,configured:()=>true})(new Request('https://shop.test/webhook',{method:'POST',body:'x'.repeat(1024*1024+1)}))).status,413);
  assert.equal(verified,0);
});
