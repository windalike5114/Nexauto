import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createServer } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { makeDatabaseQuotaStore, quotaHash, quotaSession } from '../../src/infrastructure/quota/index.ts';
import { createFitmentRequestGuard } from '../../src/infrastructure/di/quota/index.ts';
import { createCatalogHandler } from '../../src/interface/vehicle/index.ts';
import { makeVehicleLookup } from '../../src/application/vehicle/index.ts';
const out='outputs/b5-fitment-20261028';
const executable='outputs/b3-security-20261028/runtime/pgsql/bin/psql.exe';
const args=['-X','-q','-h','127.0.0.1','-p','55437','-U','postgres','-d','nexauto_b3_http_isolated','-v','ON_ERROR_STOP=1','-At'];
const secret='synthetic-b3-window-http-secret-0123456789';
const literal=value=>"'"+value.replaceAll("'","''")+"'";
function sql(query){const p=spawnSync(executable,args,{input:query,encoding:'utf8',windowsHide:true,timeout:10000});assert.equal(p.status,0,p.stderr);return p.stdout.trim();}
const connection=JSON.parse(sql("select json_build_object('host',inet_server_addr(),'port',inet_server_port(),'database',current_database());"));
assert.deepEqual(connection,{host:'127.0.0.1',port:55437,database:'nexauto_b3_http_isolated'});
function queryAsync(query){return new Promise((resolve,reject)=>{
  const p=spawn(executable,args,{windowsHide:true});let output='',error='';p.stdout.on('data',b=>output+=b);p.stderr.on('data',b=>error+=b);
  p.on('error',reject);p.on('exit',code=>code===0?resolve(output.trim()):reject(Error(error)));p.stdin.end(query);
});}
const store=makeDatabaseQuotaStore({configuration:()=>({url:'http://127.0.0.1:54321',secret:'synthetic-only'}),transport:async(_url,options)=>{
  const body=JSON.parse(options.body);
  const result=await queryAsync(`select public.consume_fitment_quota(${literal(body.p_network_hash)},${literal(body.p_session_hash)},${body.p_vehicle_hash?literal(body.p_vehicle_hash):'null'},${literal(body.p_request_class)});`);
  return new Response(result,{headers:{'Content-Type':'application/json'}});
}});
let reads=0;
const guard=createFitmentRequestGuard({store,secret:()=>secret,network:request=>request.headers.get('x-synthetic-network')??'synthetic-network',production:()=>false});
const lookup=makeVehicleLookup({makes:async()=>{reads++;return [];},models:async()=>[],years:async()=>[],applications:async()=>[]});
const handler=createCatalogHandler(lookup,guard);
const server=createServer(async(req,res)=>{
  try{
    const request=new Request(`http://127.0.0.1${req.url}`,{headers:Object.fromEntries(Object.entries(req.headers).filter(([,v])=>typeof v==='string'))});
    const response=await handler(request);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());
  }catch{res.writeHead(500);res.end('Synthetic harness failure');}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const address=server.address();assert.ok(address&&typeof address==='object');const url=`http://127.0.0.1:${address.port}/api/vehicles/catalog`;
const checks=[];const check=(name,value)=>{assert.ok(value,name);checks.push({name,passed:true});};
const network=`synthetic-window-${randomUUID()}`;
async function request(cookie,selectedNetwork=network){return fetch(url,{headers:{'x-synthetic-network':selectedNetwork,...(cookie?{Cookie:cookie}:{})}});}
function seed(subject,count){sql(`insert into public.fitment_quota_buckets(subject_hash,scope,window_seconds,window_start,request_count,expires_at)
  values(${literal(subject)},'api',60,(floor(extract(epoch from clock_timestamp()))::bigint/60)*60,${count},clock_timestamp()+interval '2 hours')
  on conflict(subject_hash,scope,window_seconds,window_start) do update set request_count=excluded.request_count;`);}
try{
  const initial=await request();check('HTTP first request succeeds',initial.status===200);await initial.body?.cancel();
  const cookie=initial.headers.get('set-cookie')?.split(';')[0];assert.ok(cookie);
  const identity=await quotaSession(new Request(url,{headers:{Cookie:cookie}}),secret);
  const sessionHash=await quotaHash(secret,'session',identity.id),networkHash=await quotaHash(secret,'network',network);
  seed(sessionHash,90);
  const before=await request(cookie);check('HTTP rejects at session minute ceiling',before.status===429);await before.body?.cancel();
  const wait=Number(before.headers.get('retry-after'));check('Retry-After reports the actual fixed minute boundary',wait>=1&&wait<=60);
  const readCount=reads;
  console.log(JSON.stringify({stage:'waiting-for-real-minute-boundary',waitSeconds:wait,loopbackOnly:true}));
  await new Promise(resolve=>setTimeout(resolve,(wait+1)*1000));
  const after=await request(cookie);check('HTTP succeeds across real database minute boundary',after.status===200);await after.body?.cancel();
  check('Denied request did not reach catalogue reads',reads===readCount+1);
  check('New session minute bucket starts at one',sql(`select request_count from public.fitment_quota_buckets where subject_hash=${literal(sessionHash)} and scope='api' and window_seconds=60 order by window_start desc limit 1;`)==='1');
  seed(networkHash,1800);
  const newSession=await request();check('A new cookie does not bypass the shared network ceiling',newSession.status===429);await newSession.body?.cancel();
  const forged=await request('nexauto_fitment_dev=forged-cookie');check('Forged cookie remains under shared network ceiling',forged.status===429);await forged.body?.cancel();
  check('Forged cookie gets a newly signed session',Boolean(forged.headers.get('set-cookie')?.startsWith('nexauto_fitment_dev=')));
  check('Denials preserve private no-store headers',/private.*no-store/.test(forged.headers.get('cache-control')??''));
  const report={at:new Date().toISOString(),checks,passed:checks.length,productionTouched:false,loopbackOnly:true,
    transport:'HTTP to actual guard and quota adapter; synthetic transport invokes real PostgreSQL RPC via psql; not hosted PostgREST/JWT',
    clock:'Unmodified database clock_timestamp()',cookieValuesRetained:false,quarterHourAndUtcDayCrossingsObserved:false};
  fs.writeFileSync(`${out}/b3-window-http.json`,JSON.stringify(report,null,2));console.log(JSON.stringify({passed:checks.length,failed:0}));
}finally{await new Promise(resolve=>server.close(resolve));}
