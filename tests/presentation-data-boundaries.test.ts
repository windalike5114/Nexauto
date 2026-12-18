import test from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {z} from 'zod';
import {readAll,makeCatalogueSnapshotRepository} from '../src/infrastructure/catalogue';
import {contactEmailMessages,orderConfirmationMessage,newOrderAlertMessage,escapeHtml,renderEmailLayout,renderRows,
  type EmailPresentation} from '../src/interface/email';
import {findMatchingVariant,getDefaultSelection,type ProductVariant} from '../src/domain/storefront';
import {productDetailContent} from '../src/interface/product-content';
const config:EmailPresentation={siteUrl:'https://shop.example.invalid',logo:'https://shop.example.invalid/logo.png',
  support:'support@example.invalid',orders:'orders@example.invalid',orderSender:'Orders <orders@example.invalid>',
  websiteSender:'Website <website@example.invalid>',noReplySender:'noreply@example.invalid'};

test('mail presentation escapes customer content without mixing internal and customer messages',()=>{
  const messages=contactEmailMessages({name:'<script>Buyer</script>',email:'buyer@example.invalid',partOrSku:'<part>',message:'Need <blades>',
    sourcePage:'Private admin note',sourceUrl:'https://shop.example.invalid/contact',productName:'A & B',productSku:'SKU-1'},config,new Date('2026-10-29T00:00:00Z'));
  assert.equal(messages.length,2);assert.equal(messages[0]?.to,config.support);assert.equal(messages[1]?.to,'buyer@example.invalid');
  assert.match(messages[0]?.html??'',/A &amp; B/);assert.doesNotMatch(messages[1]?.html??'',/Private admin note|<script>/);
  assert.match(messages[1]?.html??'',/&lt;script&gt;Buyer&lt;\/script&gt;/);
  assert.match(messages[1]?.html??'',/Need &lt;blades&gt;/);
  const empty=contactEmailMessages({name:'Buyer',email:'buyer@example.invalid',message:'Question',sourcePage:'Website',sourceUrl:config.siteUrl},config,new Date());
  assert.match(empty[0]?.text??'',/Not provided/);assert.equal(empty[1]?.type,'contact_confirmation');
});

test('order messages retain blade positions and order identity while keeping the admin link internal',()=>{
  const input={orderId:'order-12345',orderNumber:'NEX12345',email:'buyer@example.invalid',customerName:'<Buyer>',createdAt:'2026-10-29T00:00:00Z',
    currency:'nzd',subtotal:49.99,total:49.99,status:'paid',shippingAddress:{line1:'1 <Example> Road',city:'Auckland',postcode:'1010'},billingAddress:{},
    items:[{sku:'WPFP1826',productName:'Front <pair>',qty:1,unitPrice:49.99,lineTotal:49.99,
      attributes:{driver_length:'26"',passenger_length:'18"',rear_length:'12"',supplier_ref:'private-supplier-payload'}}],
    vehicle:{make:'Toyota',model:'Corolla',year:2018,series:'E210',body:'Hatch'},emailEventId:'event-1'};
  const customer=orderConfirmationMessage(input,config);
  assert.equal(customer.to,input.email);assert.equal(customer.emailEventId,'event-1');assert.match(customer.html,/Front &lt;pair&gt;/);
  assert.match(customer.html,/Driver 26/);assert.match(customer.html,/Passenger 18/);assert.match(customer.html,/Rear 12/);
  assert.doesNotMatch(customer.html,/private-supplier-payload|\/admin\/orders/);assert.match(customer.html,/1 &lt;Example&gt; Road/);
  const internal=newOrderAlertMessage({...input,customerEmail:input.email},config);
  assert.equal(internal.to,config.orders);assert.match(internal.html,/\/admin\/orders\/order-12345/);
  assert.match(internal.html,/NEX12345/);assert.match(internal.text,/Corolla/);
  const fallback=orderConfirmationMessage({...input,orderNumber:undefined,customerName:null,vehicle:null,items:[],shippingAddress:{}},config);
  assert.match(fallback.subject,/NEX12345/);assert.match(fallback.html,/Not provided/);
});

test('email layout and rows escape attributes and support optional buttons and introductions',()=>{
  assert.equal(escapeHtml('<>&"\''),'&lt;&gt;&amp;&quot;&#039;');
  assert.match(renderRows([['<Label>','<Value>']]),/&lt;Label&gt;/);
  const html=renderEmailLayout({title:'<Title>',intro:'<Intro>',body:'<p>Trusted template body</p>',button:{label:'<Open>',href:'https://shop.example.invalid/?q="'}},config);
  assert.match(html,/&lt;Title&gt;/);assert.match(html,/&lt;Intro&gt;/);assert.match(html,/q=&quot;/);
  assert.match(html,/Trusted template body/);assert.match(html,/support@example.invalid/);
  assert.doesNotMatch(renderEmailLayout({title:'Plain',body:'Body'},config),/undefined/);
});

test('catalogue pagination validates every page and does not truncate the second page',async()=>{
  const calls:number[]=[];
  const rows=await readAll(async from=>{calls.push(from);return {data:from===0?Array.from({length:1000},(_,id)=>({id})):[{id:1000}],error:null};},z.object({id:z.number()}));
  assert.equal(rows.length,1001);assert.deepEqual(calls,[0,1000]);
  assert.deepEqual(await readAll(async()=>({data:null,error:null}),z.object({id:z.number()})),[]);
  await assert.rejects(readAll(async()=>({data:[{id:'bad'}],error:null}),z.object({id:z.number()})));
  await assert.rejects(readAll(async()=>({data:[],error:{message:'synthetic storage failure'}}),z.object({id:z.number()})),/synthetic storage failure/);
});

test('catalogue snapshot decodes SDK rows and strips supplier-only display attributes',async()=>{
  let rows:unknown=[{id:'product-1',slug:'bulb-nbl5001',name:'Bulb',category_slug:'bulb',images:null,active:true,
    commerce_status:'active',content_status:'approved',checkout_enabled:true,
    product_variants:[{id:'variant-1',sku:'NBL5001',price:'29.99',stock:2,active:true,attributes:{supplier_ref:'PRIVATE',voltage:'12V'}}],product_attributes:null}];
  const client=createClient('http://127.0.0.1:54321','synthetic',{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async input=>{
    const url=new URL(String(input));assert.equal(url.searchParams.get('active'),'eq.true');assert.equal(url.searchParams.get('visibility_status'),'eq.public');return Response.json(rows);
  }}});
  const snapshot=makeCatalogueSnapshotRepository({database:()=>client,sets:async()=>[],offers:async()=>[],references:async()=>new Map(),image:()=>'/pair.png'});
  const entries=await snapshot.entries();assert.equal(entries[0]?.price,29.99);assert.equal(entries[0]?.purchasable,true);
  assert.deepEqual(entries[0]?.attributes.voltage,['12V']);assert.equal(entries[0]?.attributes.supplier_ref,undefined);
  const zero={id:'product-1',slug:'bulb-nbl5001',name:'Bulb',category_slug:'bulb',images:[],active:true,
    commerce_status:'active',content_status:'approved',checkout_enabled:true,
    product_variants:[{id:'variant-1',sku:'NBL5001',price:29.99,stock:0,active:true,attributes:{}}],product_attributes:null};
  rows=[zero];assert.equal((await snapshot.entries())[0]?.purchasable,false);
  assert.equal((await snapshot.entries())[0]?.inventoryQuantity,0);
  rows=[{...zero,product_variants:zero.product_variants.map(item=>({...item,attributes:{inventory_mode:'untracked'}}))}];
  assert.equal((await snapshot.entries())[0]?.purchasable,false);
  assert.equal((await snapshot.entries())[0]?.inventoryQuantity,0);
  rows=[{id:'bad'}];await assert.rejects(snapshot.entries());
});

test('variant selectors retain numeric values and select only matching attribute combinations',()=>{
  assert.deepEqual(getDefaultSelection({length:[0,1],side:[],style:['beam']}),{length:0,style:'beam'});
  const variants:ProductVariant[]=[{id:'v1',productId:'p1',sku:'SKU1',price:10,stock:1,active:true,attributes:{length:18,style:'beam'}}];
  assert.equal(findMatchingVariant(variants,{length:'18',style:'beam'})?.id,'v1');
  assert.equal(findMatchingVariant(variants,{length:26}),undefined);
  assert.equal(findMatchingVariant([],{}),undefined);
});

test('wiper catalogue snapshot retains the database reference price independently of sale and stock',async()=>{
  const client=createClient('http://127.0.0.1:54321','synthetic',{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async()=>Response.json([])}});
  const sets:Awaited<ReturnType<Parameters<typeof makeCatalogueSnapshotRepository>[0]['sets']>>=[{id:'pair',sku:'WPFP1826',slug:'pair',name:'Front pair',setType:'front_pair',driverLengthIn:26,
    passengerLengthIn:18,rearLengthIn:null,price:59.99,compareAtPrice:89,active:true,commerceStatus:'active',checkoutEnabled:true,purchasable:false,inventoryQuantity:0}];
  const snapshot=makeCatalogueSnapshotRepository({database:()=>client,sets:async()=>sets,offers:async()=>[],references:async()=>new Map(),image:()=>'/pair.png'});
  const entries=await snapshot.entries();
  assert.equal(entries[0]?.compareAtPrice,89);
  assert.equal(entries[0]?.price,59.99);
  assert.equal(entries[0]?.inventoryQuantity,0);
  assert.equal(entries[0]?.purchasable,false);
});

test('unknown product categories always receive generic presentation, including prototype property names',()=>{
  const input={id:'p1',slug:'unknown',name:'Unknown',category:'constructor',price:10,description:'Description',detailSections:[],videoUrl:null,
    images:[],active:true,visibilityStatus:'public',contentStatus:'approved',commerceStatus:'active',checkoutEnabled:true,purchasable:true} satisfies Parameters<typeof productDetailContent>[0];
  assert.equal(productDetailContent(input).kicker,'Replacement parts');
  assert.equal(productDetailContent({...input,category:'toString'}).kicker,'Replacement parts');
});
