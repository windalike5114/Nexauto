import test from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {makeAdminWrite} from '../src/application/admin-write';
import {makeReadAdminDashboard} from '../src/application/admin-dashboard';
import {makeAdminWriteRepository} from '../src/infrastructure/admin-write';
import {makeAdminDashboardRepository} from '../src/infrastructure/admin-dashboard';
import {parseAdminWrite} from '../src/interface/admin-write';
import {validAdminWrite,type AdminWriteCommand} from '../src/domain/admin-write';
import type {AdminDashboardRepository} from '../src/domain/admin-dashboard';
import type {AuditEvent} from '../src/domain/audit';
import type {AdminAccessResult} from '../lib/domain/admin';
const id='11111111-1111-4111-8111-111111111111',productId='22222222-2222-4222-8222-222222222222';
const actor=async():Promise<AdminAccessResult>=>({ok:true,value:{authUserId:'admin-1',email:'admin@example.invalid',role:'admin'}});
const variant:AdminWriteCommand={kind:'variant',id,price:49.99,active:true};
const fulfilled:AdminWriteCommand={kind:'fulfilment',id,status:'selected',adminNote:null};
const form=(values:Record<string,string>)=>{const result=new FormData();for(const [key,value] of Object.entries(values))result.set(key,value);return result;};
function sdk(transport:typeof fetch){return createClient('http://127.0.0.1:54321','synthetic',{
  auth:{persistSession:false,autoRefreshToken:false},global:{fetch:transport}});}

test('admin writes require central authorization before touching storage or audit',async()=>{
  let writes=0,audits=0;
  const denied=makeAdminWrite({authorize:async()=>({ok:false,error:{reason:'forbidden'}}),
    repository:{write:async()=>{writes++;return {};}},audit:{write:async()=>{audits++;}}});
  assert.deepEqual(await denied(variant),{ok:false,error:{code:'ADMIN_WRITE_FORBIDDEN'}});
  assert.equal(writes,0);assert.equal(audits,0);
  const outages=makeAdminWrite({authorize:async()=>{throw Error('private');},repository:{write:async()=>{writes++;return {};}},audit:{write:async()=>{}}});
  assert.deepEqual(await outages(variant),{ok:false,error:{code:'ADMIN_WRITE_UNAVAILABLE'}});assert.equal(writes,0);
});

test('admin fulfilment audits use server identity and the stored order relationship',async()=>{
  const events:AuditEvent[]=[];
  const write=makeAdminWrite({authorize:actor,repository:{write:async command=>{
    assert.deepEqual(command,fulfilled);return {orderId:'order-1',previousStatus:'pending'};}},audit:{write:async event=>{events.push(event);}}});
  assert.equal((await write(fulfilled)).ok,true);
  assert.equal(events[0]?.eventType,'admin_fulfilment_updated');assert.equal(events[0]?.entityId,'order-1');
  assert.equal(events[0]?.actorId,'admin-1');assert.equal(events[0]?.metadata?.nextStatus,'selected');
  const catalogue=makeAdminWrite({authorize:actor,repository:{write:async()=>({productSlug:'product-1'})},audit:{write:async event=>{events.push(event);}}});
  assert.equal((await catalogue(variant)).ok,true);assert.equal(events[1]?.eventType,'admin_product_updated');
  const failing=makeAdminWrite({authorize:actor,repository:{write:async()=>{throw Error('private SQL');}},audit:{write:async()=>{}}});
  assert.deepEqual(await failing(variant),{ok:false,error:{code:'ADMIN_WRITE_UNAVAILABLE'}});
  assert.deepEqual(await catalogue({...variant,price:-1}),{ok:false,error:{code:'ADMIN_WRITE_INVALID'}});
});

test('admin command boundaries reject invalid identities, prices, statuses and section JSON',()=>{
  assert.equal(validAdminWrite({...variant,id:'invalid'}),false);
  for(const price of [NaN,Infinity,-1,1000001])assert.equal(validAdminWrite({...variant,price}),false);
  const wiper:AdminWriteCommand={...variant,kind:'wiper',sku:'WPFP1826',compareAtPrice:null};
  assert.equal(validAdminWrite(wiper),true);
  for(const compareAtPrice of [-1,Infinity,1000001])assert.equal(validAdminWrite({...wiper,compareAtPrice}),false);
  assert.equal(validAdminWrite({...wiper,compareAtPrice:59.99}),true);
  assert.equal(validAdminWrite({...wiper,sku:'unexpected'}),false);
  assert.equal(validAdminWrite({...variant,kind:'rear'}),true);
  const product:AdminWriteCommand={...variant,kind:'product',name:'Product',description:'',videoUrl:null,detailSections:[]};
  assert.equal(validAdminWrite(product),true);assert.equal(validAdminWrite({...product,name:' '}),false);
  assert.equal(validAdminWrite(fulfilled),true);
  assert.equal(Reflect.apply(validAdminWrite,null,[{...fulfilled,status:'invented'}]),false);
  const parsed=parseAdminWrite('variant',form({variantId:id,price:'49.99',active:'on',stock:'999'}));
  assert.deepEqual(parsed,variant);assert.equal('stock' in parsed,false);
  assert.throws(()=>parseAdminWrite('variant',form({variantId:id,price:''})));
  assert.throws(()=>parseAdminWrite('fulfilment',form({fulfillmentId:id,status:'invented'})));
  assert.throws(()=>parseAdminWrite('product',form({productId:id,name:'Product',price:'10',detailSections:'{broken'})));
  assert.throws(()=>parseAdminWrite('product',form({productId:id,name:'Product',price:'10',videoUrl:'javascript:alert(1)'})));
});

test('variant storage synchronises the product display price without writing warehouse stock',async()=>{
  const writes:Array<{table:string;body:Record<string,unknown>}>=[];
  const client=sdk(async(input,init)=>{
    const url=new URL(String(input)),table=url.pathname.split('/').at(-1)??'';
    if(init?.method==='PATCH'){
      const body=JSON.parse(String(init.body));writes.push({table,body});
      return Response.json({id:url.searchParams.get('id')?.slice(3)});
    }
    if(table==='products')return Response.json({slug:'current-product'});
    return Response.json(url.searchParams.get('select')==='product_id'?{product_id:productId}:[{price:'49.99'},{price:29.99}]);
  });
  const result=await makeAdminWriteRepository(()=>client).write(variant);
  assert.deepEqual(result,{productSlug:'current-product'});
  assert.equal(writes[0]?.body.price,49.99);assert.equal(writes[1]?.body.price,29.99);
  assert.equal(writes.some(write=>'stock' in write.body),false);
});

test('fulfilment storage changes only status and note and preserves application attributes',async()=>{
  let patch:Record<string,unknown>={};
  const client=sdk(async(_input,init)=>{
    if(init?.method==='PATCH'){patch=JSON.parse(String(init.body));return Response.json({id});}
    return Response.json({id,order_id:'order-1',connector_status:'pending'});
  });
  assert.deepEqual(await makeAdminWriteRepository(()=>client).write(fulfilled),{orderId:'order-1',previousStatus:'pending'});
  assert.deepEqual(Object.keys(patch).sort(),['admin_note','connector_status','updated_at']);
  const wrong=sdk(async()=>Response.json({id:productId,order_id:'order-1',connector_status:'pending'}));
  await assert.rejects(makeAdminWriteRepository(()=>wrong).write(fulfilled),/identity mismatch/);
});

test('dashboard use cases return typed failures and all reads use injected repositories',async()=>{
  const repository:AdminDashboardRepository={orders:async()=>[],variants:async()=>[],catalogue:async()=>({variants:[],wiperSets:[],rearAddons:[]}),
    content:async()=>[],emails:async()=>[],customers:async()=>[],enquiries:async()=>[]};
  const read=makeReadAdminDashboard(repository,actor);
  assert.equal((await read.overview()).ok,true);
  for(const operation of [read.orders,read.catalogue,read.content,read.emails,read.customers,read.enquiries])assert.equal((await operation()).ok,true);
  assert.deepEqual(await makeReadAdminDashboard(repository,async()=>({ok:false,error:{reason:'signed_out'}})).orders(),{ok:false,error:{code:'ADMIN_READ_FORBIDDEN'}});
  assert.deepEqual(await makeReadAdminDashboard({...repository,orders:async()=>{throw Error('private');}},actor).orders(),{ok:false,error:{code:'ADMIN_READ_UNAVAILABLE'}});
  const queries:string[]=[];
  const client=sdk(async input=>{queries.push(String(input));return Response.json([]);});
  const stored=makeAdminDashboardRepository({database:()=>client,offers:async()=>[]});
  assert.deepEqual(await stored.orders(),[]);assert.deepEqual(await stored.variants(),[]);
  assert.deepEqual(await stored.catalogue(),{variants:[],wiperSets:[],rearAddons:[]});
  assert.deepEqual(await stored.content(),[]);assert.deepEqual(await stored.emails(),[]);
  assert.deepEqual(await stored.customers(),[]);assert.deepEqual(await stored.enquiries(),[]);
  assert.ok(queries.some(url=>url.includes('status=in.%28paid%2Crefunded%29')));
});
