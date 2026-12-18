'use client';
import {useState} from 'react';
import Link from 'next/link';
import {requestAuthentication,type AuthContinuation,type AuthSession} from '@/src/interface/auth';

type Props={session:AuthSession;returnTo:AuthContinuation;refresh:()=>Promise<void>;signOut:()=>Promise<void>;busy:boolean;notice:string};
export function PendingVerification({session,returnTo,refresh,signOut,busy,notice}:Props){
  const [pending,setPending]=useState(false),[message,setMessage]=useState('');
  const [checking,setChecking]=useState(false);
  const disabled=pending||checking||busy;
  async function check(){
    if(disabled)return;
    setChecking(true);setMessage('');
    try{await refresh();}finally{setChecking(false);}
  }
  async function resend(){
    if(pending)return;
    setPending(true);setMessage('');
    try{
      const result=await requestAuthentication({action:'resend-confirmation',returnTo});
      setMessage(result.ok?'Check your inbox for a verification link.':result.error.message);
    }finally{setPending(false);}
  }
  return <section className="mx-auto max-w-md space-y-5 rounded-lg border border-black/10 bg-white p-6 shadow-panel">
    <div><h2 className="text-xl font-black">You’re signed in</h2><p className="mt-2 break-words text-sm text-steel">{session.email}</p></div>
    <p className="text-sm leading-6 text-steel">You can shop and check out now. Verify your email to access orders, saved details and account security settings.</p>
    <Link href="/checkout" className="flex h-12 items-center justify-center rounded bg-signal px-4 font-black text-white">Continue to checkout</Link>
    <div className="flex flex-wrap gap-4 text-sm font-bold">
      <button type="button" disabled={disabled} onClick={()=>void resend()} className="underline disabled:opacity-50">{pending?'Sending…':'Send verification email'}</button>
      <button type="button" disabled={disabled} onClick={()=>void check()} className="underline">{checking?'Checking…':'Check verification'}</button>
      <button type="button" disabled={disabled} onClick={()=>void signOut()} className="underline">{busy?'Signing out…':'Sign out'}</button>
    </div>
    {message?<p role="status" className="text-sm text-steel">{message}</p>:null}
    {notice?<p role="alert" className="text-sm text-signal">{notice}</p>:null}
  </section>;
}
