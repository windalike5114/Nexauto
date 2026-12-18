import assert from "node:assert/strict";
import {NextRequest} from 'next/server';
import test from "node:test";
import { getSafeAuthErrorMessage } from "../src/interface/auth";
import {
  getAuthCallbackRedirectTarget,
  getAuthCallbackUrl,
  parsePasswordResetInput,
  parseSignInInput,
  parseSignUpInput
} from "../src/interface/auth";

import {makeAuthCallbackHandler} from '../src/interface/auth';
import {updateSession} from '../src/infrastructure/di/session-middleware';

test("sign-up input normalizes email and trims name", () => {
  const input = parseSignUpInput({
    name: "  Frank  ",
    email: "  Buyer@Example.CO.NZ  ",
    password: "secret1",
    confirmPassword: "secret1"
  });

  assert.deepEqual(input, {
    name: "Frank",
    email: "buyer@example.co.nz",
    password: "secret1"
  });
});

test("sign-up validation rejects invalid email, short password, and mismatched confirmation", () => {
  assert.throws(
    () =>
      parseSignUpInput({
        name: "",
        email: "not-an-email",
        password: "123",
        confirmPassword: "456"
      }),
    /valid email|at least 6|Passwords do not match/
  );
});

test("sign-in and reset validation normalize email without changing password", () => {
  const signIn = parseSignInInput({ email: "  USER@Example.co.nz ", password: " Pass Word " });
  const reset = parsePasswordResetInput({ email: "  USER@Example.co.nz " });

  assert.equal(signIn.email, "user@example.co.nz");
  assert.equal(signIn.password, " Pass Word ");
  assert.equal(reset.email, "user@example.co.nz");
});

test("auth callback target only allows safe internal redirects", () => {
  assert.equal(getAuthCallbackRedirectTarget("/account"), "/account");
  assert.equal(getAuthCallbackRedirectTarget("/account?tab=orders"), "/account?tab=orders");
  assert.equal(getAuthCallbackRedirectTarget("https://evil.example"), "/account");
  assert.equal(getAuthCallbackRedirectTarget("//evil.example"), "/account");
  assert.equal(getAuthCallbackRedirectTarget("/\\evil"), "/account");
});

test("auth callback URL points to the exchange route", () => {
  assert.equal(
    getAuthCallbackUrl("https://nexautoparts.co.nz", "/account"),
    "https://nexautoparts.co.nz/auth/callback?next=%2Faccount"
  );
});

test("auth errors are mapped to safe customer-facing messages", () => {
  assert.equal(
    getSafeAuthErrorMessage({ message: "Error sending confirmation email", status: 500 }),
    "We could not send the confirmation email right now. Please try again later."
  );
  assert.equal(
    getSafeAuthErrorMessage({ message: "Invalid login credentials", status: 400 }),
    "Email or password is incorrect."
  );
  assert.equal(
    getSafeAuthErrorMessage({ message: "User already registered", status: 400 }),
    "If this email already has an account, please sign in or use Forgot Password."
  );
});

test('auth callback exchanges one code, rejects ambiguous codes and restricts redirect targets',async()=>{
 const codes:string[]=[];
 const handler=makeAuthCallbackHandler(async code=>{codes.push(code);return code==='valid';});
 for(const next of ['/account','https://evil.invalid','//evil.invalid','/\\evil']){
  const response=await handler(new Request('https://shop.test/auth/callback?'+new URLSearchParams({code:'valid',next})));
  assert.equal(response.headers.get('location'),'https://shop.test'+(next==='/account'?next:'/account'));
  assert.match(response.headers.get('cache-control')??'',/private.*no-store/);
 }
 for(const query of ['','code=bad','code=valid&code=other']){
  const response=await handler(new Request('https://shop.test/auth/callback?'+query));
  assert.equal(response.headers.get('location'),'https://shop.test/account?auth=invalid-link');
 }
 assert.equal(codes.length,5);
});

test("middleware treats stale Supabase refresh cookies as signed out", async () => {
  const expiry=Math.floor(Date.now()/1000)-60;
  const token=[Buffer.from('{"alg":"HS256"}').toString('base64url'),Buffer.from(JSON.stringify({exp:expiry,sub:'11111111-1111-4111-8111-111111111111'})).toString('base64url'),'synthetic'].join('.');
  const session={access_token:token,refresh_token:'expired-refresh',token_type:'bearer',expires_in:3600,expires_at:expiry};
  const request=new NextRequest('https://shop.test/account',{headers:{cookie:'sb-127-auth-token=base64-'+Buffer.from(JSON.stringify(session)).toString('base64url')}});
  let refreshes=0;
  const response=await updateSession(request,{url:'http://127.0.0.1:54321',key:'synthetic',transport:async()=>{
    refreshes++;return Response.json({code:'refresh_token_not_found',message:'Refresh token not found'},{status:400});
  }});
  assert.equal(response.status,200);assert.equal(refreshes,1);
  assert(response.cookies.getAll().every(cookie=>cookie.value===''));
});
