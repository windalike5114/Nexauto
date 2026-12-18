import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {spawnSync,spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
const root=path.resolve('outputs/draft-followup-20261216');fs.mkdirSync(root,{recursive:true});
const bin=path.resolve('outputs/b3-security-20261028/runtime/pgsql/bin');
const work=fs.mkdtempSync(path.join(root,'postgres-')),data=path.join(work,'data');
const args=['-X','-q','-h','127.0.0.1','-p','55454','-U','postgres','-d','postgres','-At','-v','ON_ERROR_STOP=1'];
const quote=value=>"'"+String(value).replaceAll("'","''")+"'",json=value=>quote(JSON.stringify(value))+'::jsonb';
const digest=value=>createHash('sha256').update(value).digest('hex');
function command(name,parameters,input){
  const r=spawnSync(path.join(bin,name+'.exe'),parameters,{input,encoding:'utf8',windowsHide:true,timeout:30000,stdio:name==='pg_ctl'?'ignore':'pipe'});
  assert.ifError(r.error);assert.equal(r.status,0,r.stderr);return (r.stdout??'').trim();
}
const sql=query=>command('psql',args,query);
function concurrent(query){return new Promise((resolve,reject)=>{
  const child=spawn(path.join(bin,'psql.exe'),args,{windowsHide:true});let out='',err='';
  child.stdout.on('data',v=>out+=v);child.stderr.on('data',v=>err+=v);child.on('error',reject);
  child.on('exit',code=>code===0?resolve(out.trim()):reject(Error(err)));child.stdin.end(query);
});}
const items=[{sku:'NBL5010',name:'Synthetic bulb',qty:1,reference:{productId:'bulb',variantId:'NBL5010',category:'bulb'}}];
function draft(email=String(randomUUID())+'@example.com',age=31){
  const subject=digest(randomUUID());
  const row=JSON.parse(sql(`select save_checkout_progress(${quote(subject)},0,${quote(email)},${json(items)},null);`));
  sql(`update checkout_progress set created_at=now()-interval '2 hours',updated_at=now()-interval '${age} minutes' where id=${quote(row.id)};`);
  return {...row,subject,email};
}
const claim=(row,stage='30m')=>`set role service_role;select count(*) from claim_checkout_draft_followup(${quote(row.id)},${row.revision},${quote(stage)});`;
const count=row=>sql(`select count(*) from checkout_draft_followup_candidates(${quote(row.id)});`);
function order(email,age=31){
  return sql(`insert into orders(email,status,inventory_state,stripe_session_id,items_snapshot,created_at)
    values(${quote(email)},'pending','reserved','cs_live_synthetic_${randomUUID()}','{"items":[]}',now()-interval '${age} minutes') returning id;`);
}
command('initdb',['-D',data,'-U','postgres','-A','trust','--no-locale','-E','UTF8']);
command('pg_ctl',['-D',data,'-l',path.join(work,'server.log'),'-o','-h 127.0.0.1 -p 55454','-w','start']);
try{
  sql(`create role anon;create role authenticated;create role service_role bypassrls;
    create table orders(id uuid primary key default gen_random_uuid(),email text,created_at timestamptz default now(),status text,
      inventory_state text,stripe_session_id text,stripe_payment_intent_id text,items_snapshot jsonb,customer_profile_id uuid);
    create table stripe_webhook_events(stripe_session_id text,related_order_id uuid,event_type text);
    create table checkout_followup_deliveries(order_id uuid,reminder_stage text,email text,customer_profile_id uuid,claimed_at timestamptz default now(),
      sent_at timestamptz,unsubscribe_token uuid default gen_random_uuid(),unsubscribed_at timestamptz,primary key(order_id,reminder_stage));
    grant select,insert,update,delete on all tables in schema public to service_role;`);
  const payment=fs.readFileSync('supabase/migrations/20261129094755_checkout_followup_payment_reminders.sql','utf8');
  for(const match of payment.matchAll(/create function public\.[\s\S]*?\$\$;/g))sql(match[0]);
  sql(fs.readFileSync('supabase/migrations/20261213100904_checkout_progress.sql','utf8'));
  const historical=JSON.parse(sql(`select save_checkout_progress('${'a'.repeat(64)}',0,'old@example.com','[{"sku":"OLD","name":"Old","qty":1}]',null);`));
  sql(fs.readFileSync('supabase/migrations/20261216105800_checkout_draft_followup.sql','utf8'));
  const legacy=draft(undefined,61);assert.equal(sql(claim(legacy,'1h')),'1');
  sql(fs.readFileSync('supabase/migrations/20261217000000_checkout_draft_followup_next_day.sql','utf8'));
  sql(`update checkout_progress set updated_at=now()-interval '24 hours' where id=${quote(legacy.id)};`);
  assert.equal(count(legacy),'0');
  const due=draft();assert.equal(count(due),'1');
  const claims=await Promise.all(Array.from({length:8},()=>concurrent(claim(due))));assert.equal(claims.filter(value=>value==='1').length,1);
  assert.equal(count(due),'0');
  sql(`update checkout_progress set updated_at=now()-interval '24 hours' where id=${quote(due.id)};`);
  assert.equal(count(due),'0');
  sql(`update checkout_draft_followup_deliveries set claimed_at=now()-interval '26 minutes' where draft_id=${quote(due.id)};`);
  assert.equal(count(due),'1');assert.equal(sql(claim(due,'24h')),'1');assert.equal(sql(claim(due,'24h')),'0');
  assert.equal(sql(`select count(*) from checkout_draft_followup_deliveries where draft_id=${quote(due.id)}`),'2');
  for(const [age,expected] of [[29,0],[30,1],[59,1],[60,0],[1439,0],[1440,1],[1499,1],[1500,0]])assert.equal(count(draft(undefined,age)),String(expected));
  for(const email of ['admin@nexautoparts.co.nz','test@example.invalid'])assert.equal(count(draft(email)),'0');
  const historicalId=sql(`update checkout_progress set updated_at=now()-interval '31 minutes' where subject_hash='${'a'.repeat(64)}' returning id;`);
  assert.equal(count({...historical,id:historicalId}),'0');
  const paid=draft();order(paid.email,0);assert.equal(count(paid),'0');
  const edited=draft();sql(`update checkout_progress set revision=revision+1,updated_at=now() where id=${quote(edited.id)}`);
  assert.equal(sql(claim(edited)),'0');assert.equal(sql(`select checkout_draft_followup_active(${quote(edited.id)},${edited.revision})`),'f');
  const unsub=draft();sql(claim(unsub));sql(`update checkout_draft_followup_deliveries set unsubscribed_at=now() where draft_id=${quote(unsub.id)}`);
  assert.equal(count(draft(unsub.email)),'0');
  assert.equal(sql(`select checkout_followup_delivery_blocked(${quote(randomUUID())},${quote(unsub.email)},null,'30m')`),'t');
  const oldUnsub=draft();sql(`insert into checkout_followup_deliveries(order_id,reminder_stage,email,unsubscribed_at) values(${quote(randomUUID())},'30m',${quote(oldUnsub.email)},now())`);
  assert.equal(count(oldUnsub),'0');
  const handoff=draft();sql(claim(handoff));
  const handedOrder=order(handoff.email);sql(`update checkout_progress set order_id=${quote(handedOrder)} where id=${quote(handoff.id)};`);
  assert.equal(count(handoff),'0');assert.equal(sql(`select checkout_followup_delivery_blocked(${quote(handedOrder)},${quote(handoff.email)},null,'30m')`),'t');
  sql(`update checkout_draft_followup_deliveries set claimed_at=now()-interval '26 minutes' where draft_id=${quote(handoff.id)};`);
  assert.equal(sql(`select checkout_followup_delivery_blocked(${quote(handedOrder)},${quote(handoff.email)},null,'1h')`),'f');
  const race=draft();const olderOrder=order(race.email,125);
  sql(`update orders set created_at=now()-interval '125 minutes' where id=${quote(olderOrder)};update checkout_progress set created_at=now()-interval '130 minutes' where id=${quote(race.id)}`);
  assert.equal(count(race),'0');
  const parallel=draft();const parallelOrder=order(parallel.email,45);
  sql(`update checkout_progress set created_at=now()-interval '40 minutes' where id=${quote(parallel.id)}`);
  const raceClaims=await Promise.all([concurrent(claim(parallel)),concurrent(`set role service_role;select count(*) from claim_checkout_followup(${quote(parallelOrder)},'30m');`)]);
  assert.equal(raceClaims.reduce((sum,value)=>sum+Number(value),0),1);
  const returning=draft();sql(claim(returning));const hash=digest('synthetic-return-token');
  sql(`update checkout_draft_followup_deliveries set return_token_hash=${quote(hash)},return_expires_at=now()+interval '1 day' where draft_id=${quote(returning.id)}`);
  const details=JSON.parse(sql(`select checkout_draft_return_details(${quote(hash)})`));assert(!JSON.stringify(details).includes('subject_hash'));
  const subjects=Array.from({length:8},()=>digest(randomUUID()));
  const restored=await Promise.all(subjects.map(subject=>concurrent(`select resume_checkout_draft(${quote(hash)},${quote(subject)},${returning.revision})`)));
  assert.equal(restored.filter(value=>value==='t').length,1);assert.equal(sql(`select count(*) from checkout_progress where subject_hash=${quote(returning.subject)}`),'0');
  const current=JSON.parse(sql(`select to_jsonb(p) from checkout_progress p where id=${quote(returning.id)}`));
  sql(`select save_checkout_progress(${quote(current.subject_hash)},${current.revision},'changed@example.com',${json(items)},null);`);
  assert.equal(sql(`select checkout_draft_return_details(${quote(hash)}) is null`),'t');
  sql(`delete from checkout_progress where email=${quote(unsub.email)}`);
  assert.equal(sql(`select checkout_draft_followup_blocked(${quote(randomUUID())},${quote(unsub.email)},'30m')`),'t');
  for(const role of ['anon','authenticated'])assert.throws(()=>sql(`set role ${role};select * from checkout_draft_followup_candidates();`),/permission denied/);
  const report={syntheticLocalOnly:true,emailsSent:0,concurrentClaims:8,oneClaim:true,twoStageLimit:true,crossChannelRaceDeduplicated:true,
    unsubscribeShared:true,convertedDraftSkipped:true,activityRechecked:true,concurrentResumeSingleOwner:true,emailChangeRevokesLinks:true,
    historicalDraftsExcluded:true,internalAndSyntheticEmailsExcluded:true,retentionPreservesUnsubscribe:true,privateRolesDenied:true};
  fs.writeFileSync(path.join(root,'postgres-next-day-verification.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{command('pg_ctl',['-D',data,'-m','fast','-w','stop']);}

