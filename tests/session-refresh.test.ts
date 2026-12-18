import test from 'node:test';
import assert from 'node:assert/strict';
import {NextRequest} from 'next/server';
import {updateSession} from '../src/infrastructure/di/session-middleware';
import {sessionRefreshRequired} from '../src/domain/auth';

const user={id:'11111111-1111-4111-8111-111111111111',email:'buyer@example.invalid',aud:'authenticated',role:'authenticated',email_confirmed_at:'2026-10-28T00:00:00Z',app_metadata:{},user_metadata:{}};
const jwt=(expires:number)=>[Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),
  Buffer.from(JSON.stringify({sub:user.id,exp:expires,iss:'http://127.0.0.1:54321/auth/v1',aud:'authenticated',role:'authenticated'})).toString('base64url'),'synthetic-signature'].join('.');
test('SDK refresh forwards refreshed cookies and prevents shared caching of session tokens',async()=>{
  const now=Math.floor(Date.now()/1000),calls:string[]=[];
  const session={access_token:jwt(now-60),refresh_token:'synthetic-refresh',token_type:'bearer',expires_in:3600,expires_at:now-60,user};
  const cookie='base64-'+Buffer.from(JSON.stringify(session)).toString('base64url');
  const request=new NextRequest('https://shop.test/account',{headers:{cookie:'sb-127-auth-token='+cookie}});
  const response=await updateSession(request,{url:'http://127.0.0.1:54321',key:'synthetic',transport:async(input)=>{
    const url=String(input);calls.push(url);
    return Response.json(url.includes('/token')?{...session,access_token:jwt(now+3600),expires_at:now+3600}:user);
  }});
  assert.ok(calls.some(url=>url.includes('/token?grant_type=refresh_token')));
  assert.ok(response.cookies.getAll().some(entry=>entry.name.startsWith('sb-127-auth-token')));
  assert.match(response.headers.get('cache-control')??'',/private.*no-store/);
  assert.equal(response.headers.get('expires'),'0');assert.equal(response.headers.get('pragma'),'no-cache');
  assert.ok(request.cookies.getAll().some(entry=>entry.name.startsWith('sb-127-auth-token')));
});

test('signed-out middleware does not call a provider or invent session cookies',async()=>{
  let calls=0;
  const response=await updateSession(new NextRequest('https://shop.test/account'),{url:'http://127.0.0.1:54321',key:'synthetic',transport:async()=>{calls++;throw Error('unexpected');}});
  assert.equal(calls,0);assert.deepEqual(response.cookies.getAll(),[]);
});

test('public vehicle and catalogue requests do not refresh expired account tokens',async()=>{
  const expires=Math.floor(Date.now()/1000)-60;
  const session={access_token:jwt(expires),refresh_token:'synthetic-refresh',token_type:'bearer',expires_in:3600,expires_at:expires,user};
  const cookie='sb-127-auth-token=base64-'+Buffer.from(JSON.stringify(session)).toString('base64url');
  let calls=0;
  for(const path of ['/','/specials','/shop','/shop/parts','/parts','/wipers/WPFP1426','/oil-filters/NOF1','/brake-pads/NBP1','/bulbs/NBL1','/products/1',
    '/api/vehicles/catalog','/api/vehicles/makes','/api/vehicles/models','/api/vehicles/years','/api/vehicles/applications','/api/catalogue/page','/api/fitment/wipers/results']){
    const request=new NextRequest('https://shop.test'+path,{headers:{cookie}});
    assert.equal(sessionRefreshRequired(path),false,path);
    const response=await updateSession(request,{url:'http://127.0.0.1:54321',key:'synthetic',transport:async()=>{calls++;throw Error('Unexpected auth request');}});
    assert.equal(response.status,200,path);
    assert.equal(response.headers.get('x-middleware-request-cookie')??request.headers.get('cookie'),cookie);
    assert.deepEqual(response.cookies.getAll(),[]);
  }
  assert.equal(calls,0);
});

test('account, checkout, admin and similarly named routes retain session validation',()=>{
  for(const path of ['/account','/account/orders','/cart','/checkout','/admin','/admin/orders','/auth/callback','/api/auth/session','/api/account',
    '/api/checkout','/api/admin/orders','/api/vehicles-admin','/api/catalogue-admin','/shop-admin','/specials-admin']){
    assert.equal(sessionRefreshRequired(path),true,path);
  }
});
