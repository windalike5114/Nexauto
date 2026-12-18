import test from 'node:test';
import assert from 'node:assert/strict';
import {requestCheckout,validateCheckoutDetails,type CheckoutPayload} from '../src/interface/checkout';
import {requestContact} from '../src/interface/contact';
const address={recipientName:'Buyer',phone:'021000000',line1:'1 Example Road',city:'Auckland',postcode:'1010',country:'NZ'} satisfies CheckoutPayload['shippingAddress'];
const payload:CheckoutPayload={items:[],customer:{email:'buyer@example.invalid'},shippingAddress:address,welcomeRewardApplied:false};

test('checkout details share the server schema and reject invalid delivery fields',()=>{
  const valid=validateCheckoutDetails(' buyer@example.invalid ',{...address,line1:' 1 Example Road '});
  assert.equal(valid.success,true);if(valid.success)assert.equal(valid.data.address.line1,'1 Example Road');
  assert.equal(validateCheckoutDetails('bad',address).success,false);
  assert.equal(validateCheckoutDetails('buyer@example.invalid',{...address,phone:'1'}).success,false);
  for(const postcode of ['ABCD','101','10101','10 10']){
    assert.equal(validateCheckoutDetails('buyer@example.invalid',{...address,postcode}).success,false);
  }
  assert.equal(validateCheckoutDetails('buyer@example.invalid',{...address,postcode:'0110'}).success,true);
});

test('checkout browser request bootstraps its session and binds idempotency to the complete payload',async()=>{
  const methods:string[]=[],hashes:string[]=[];
  const transport:typeof fetch=async(_url,init)=>{
    methods.push(init?.method??'GET');
    if(init?.method==='GET')return Response.json({ready:true});
    assert.equal(new Headers(init?.headers).get('x-checkout-request-id'),'request-1');
    assert.deepEqual(JSON.parse(String(init?.body)),payload);
    return Response.json({url:'https://checkout.example.invalid/session-1'});
  };
  const result=await requestCheckout(payload,hash=>{hashes.push(hash);return 'request-1';},transport);
  assert.deepEqual(result,{ok:true,value:'https://checkout.example.invalid/session-1'});
  assert.deepEqual(methods,['GET','POST']);assert.match(hashes[0]??'',/^[0-9a-f]{64}$/);
  await requestCheckout(payload,hash=>{hashes.push(hash);return 'request-1';},transport);
  assert.equal(hashes[0],hashes[1]);
  await requestCheckout({...payload,couponCode:'SAVE10'},hash=>{hashes.push(hash);return 'request-2';},async()=>Response.json({url:'https://checkout.example.invalid/changed'}));
  assert.notEqual(hashes[0],hashes[2]);
});

test('checkout browser refuses failed bootstrap, malformed replies, and unsafe redirects',async()=>{
  let posts=0;
  const failed=await requestCheckout(payload,()=> 'request-1',async(_url,init)=>{
    if(init?.method==='POST')posts++;return Response.json({error:'down'},{status:503});
  });
  assert.equal(failed.ok,false);assert.equal(posts,0);
  for(const value of [{url:'javascript:alert(1)'},{url:'http://checkout.example.invalid'},{url:'https://buyer:secret@checkout.example.invalid'},
    {url:4},{error:'Cart unavailable'}]){
    const result=await requestCheckout(payload,()=> 'request-1',async(_url,init)=>init?.method==='GET'?Response.json({ready:true}):Response.json(value));
    assert.equal(result.ok,false);
  }
  assert.equal((await requestCheckout(payload,()=> 'request-1',async()=>{throw Error('offline');})).ok,false);
});

test('contact browser accepts only a validated success response',async()=>{
  const contact={name:'Buyer',email:'buyer@example.invalid',message:'Synthetic enquiry'};
  assert.equal((await requestContact(contact,async()=>Response.json({ok:true}))).ok,true);
  assert.deepEqual(await requestContact(contact,async()=>Response.json({error:'Missing address'},{status:400})),{ok:false,error:{message:'Missing address'}});
  assert.equal((await requestContact(contact,async()=>Response.json({ok:'true'}))).ok,false);
  assert.equal((await requestContact(contact,async()=>{throw Error('private');})).ok,false);
});
