import assert from 'node:assert/strict';
import fs from 'node:fs';
const origin='http://127.0.0.1:3104',checks=[];
const payload={items:[{productId:'synthetic',variantId:'synthetic',sku:'B4-SYNTHETIC',name:'Synthetic',category:'manual',qty:1,price:10,attributes:{}}],shippingAddress:{recipientName:'Synthetic Fixture',phone:'000000000',line1:'Synthetic fixture only',city:'Auckland',postcode:'1010',country:'NZ',source:'manual'}};
async function one(name,path,options,status){const response=await fetch(origin+path,options);const cookie=response.headers.getSetCookie();const body=await response.text();assert.equal(response.status,status,name);checks.push({name,status:response.status,cookieIssued:cookie.length>0,privateCache:response.headers.get('cache-control')});return {response,cookie,body};}
const identity=await one('Guest identity can be established before creating any order','/api/checkout',{method:'GET'},200);assert.ok(identity.cookie.some(value=>value.startsWith('nexauto_fitment_dev=')));
const headers={'Content-Type':'application/json','x-checkout-request-id':'b4-built-synthetic'};
await one('Missing stable guest session stops before order/payment operations','/api/checkout',{method:'POST',headers,body:JSON.stringify(payload)},428);
await one('Missing request key rejected','/api/checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)},400);
await one('Malformed body rejected','/api/checkout',{method:'POST',headers,body:'{'},400);
await one('Oversized body rejected','/api/checkout',{method:'POST',headers,body:'x'.repeat(65537)},413);
await one('Cross-site checkout rejected','/api/checkout',{method:'POST',headers:{...headers,'sec-fetch-site':'cross-site'},body:'{}'},403);
await one('Wrong content type rejected','/api/checkout',{method:'POST',headers:{'Content-Type':'text/plain'},body:'{}'},415);
await one('Checkout page renders','/checkout',{method:'GET'},200);
fs.writeFileSync('outputs/b4-checkout-20261028/built-http.json',JSON.stringify({checkedAt:new Date().toISOString(),loopbackOnly:true,ordersOrPaymentSessionsCreated:false,cookieValuesRetained:false,checks,passed:checks.length},null,2));console.log(JSON.stringify({passed:checks.length,failed:0}));
