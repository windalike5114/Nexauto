import test from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {makeWiperReader} from '../src/infrastructure/storefront-read';
import {blackFriday} from '../src/domain/campaign';

const single={id:'single',sku:'WPFP0024',slug:'single-24',name:'One front blade',set_type:'front_single',
  driver_length_in:'24',passenger_length_in:null,rear_length_in:null,price:'30',compare_at_price:'45',
  active:true,visibility_status:'public',content_status:'approved',commerce_status:'active',checkout_enabled:true};

test('single product reads use their own SKU and type while pair SKU normalization remains unchanged',async()=>{
  const requests:URL[]=[];
  const db=createClient('https://fixture.invalid','fixture',{auth:{persistSession:false},global:{fetch:async input=>{
    const url=new URL(String(input));requests.push(url);
    const row=url.searchParams.get('set_type')==='eq.front_pair'
      ? {...single,id:'pair',sku:'WPFP2418',set_type:'front_pair',driver_length_in:24,passenger_length_in:18}:single;
    return new Response(JSON.stringify(url.searchParams.has('set_type')?row:[row]),
    {headers:{'content-type':'application/json'}});
  }}});
  const reader=makeWiperReader({database:()=>db,inventory:{availability:async skus=>Object.fromEntries(skus.map(sku=>[sku,5]))}});
  const one=await reader.getWiperSetBySku('WPFP0024');
  assert.equal(one?.passengerLengthIn,null);
  assert.equal(one?.setType,'front_single');assert.equal(one?.price,30);assert.equal(one?.compareAtPrice,45);
  assert.equal(requests[0]?.searchParams.get('sku'),'eq.WPFP0024');
  assert.equal(requests[0]?.searchParams.get('set_type'),'eq.front_single');
  assert.equal((await reader.getWiperSetBySku('WPFP1824'))?.sku,'WPFP1824');
  assert.equal((await reader.listWiperSets())[0]?.sku,'WPFP0024');
  assert.equal((await reader.getWiperSetsByIds(['single']))[0]?.purchasable,true);
  assert.equal(await reader.getWiperSetBySku('WPFP0000'),null);
});

test('single reader respects stock, rejects malformed shape, and contains no invented available stock',async()=>{
  let row={...single};
  const db=createClient('https://fixture.invalid','fixture',{auth:{persistSession:false},global:{fetch:async()=>
    new Response(JSON.stringify([row]),{headers:{'content-type':'application/json'}})}});
  const reader=makeWiperReader({database:()=>db,inventory:{availability:async()=>({WPFP0024:0})}});
  assert.equal((await reader.listWiperSets())[0]?.purchasable,false);
  assert.equal((await reader.listWiperSets())[0]?.inventoryQuantity,0);
  row={...single,sku:'WPFP2424'};
  assert.deepEqual(await reader.listWiperSets(),[]);
});

test('single fronts remain normal available products after Black Friday ends',async t=>{
  t.mock.method(Date,'now',()=>blackFriday.end+86400000);
  const db=createClient('https://fixture.invalid','fixture',{auth:{persistSession:false},global:{fetch:async()=>
    Response.json([single])}});
  const reader=makeWiperReader({database:()=>db,inventory:{availability:async()=>({WPFP0024:999})}});
  const products=await reader.listWiperSets();
  assert.equal(products.length,1);
  assert.equal(products[0]?.sku,'WPFP0024');
  assert.equal(products[0]?.purchasable,true);
  assert.equal(products[0]?.price,30);
  assert.equal(products[0]?.compareAtPrice,45);
});
