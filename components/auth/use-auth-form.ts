'use client';
import { useState,type FormEvent } from 'react';
import { publishAuthChange,publishRegistration,requestAuthentication,type AuthContinuation } from '@/src/interface/auth';
import type { AccountMode } from '@/src/interface/account';

export type AuthFields = { name: string; email: string; password: string; confirmPassword: string };
export function useAuthForm(initialMode: AccountMode,onSignedIn: () => Promise<void>,defaults: Partial<AuthFields> = {},returnTo:AuthContinuation='/account') {
  const [mode,setMode] = useState<AccountMode>(initialMode);
  const [fields,setFields] = useState<AuthFields>({name:'',email:'',password:'',confirmPassword:'',...defaults});
  const [isPending,setPending] = useState(false),[message,setMessage] = useState('');
  const [needsConfirmation,setNeedsConfirmation]=useState(false);
  function setField(field: keyof AuthFields,value: string) { setFields(previous => ({...previous,[field]:value})); }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;
    setPending(true); setMessage('');
    try {
      const result = await requestAuthentication({action:mode,input:fields,returnTo});
      if (!result.ok) { setNeedsConfirmation(result.error.code==='AUTH_UNCONFIRMED');setMessage(result.error.message); return; }
      setNeedsConfirmation(result.value==='confirmation-required');
      if (mode === 'sign-up') publishRegistration(result.value === 'signed-in');
      if (result.value === 'signed-in') {
        setFields(previous => ({...previous,password:'',confirmPassword:''}));
        setMessage(mode === 'sign-up' ? 'Account created and signed in.' : 'Signed in successfully.');
        publishAuthChange(); await onSignedIn(); return;
      }
      setMessage(result.value === 'reset-sent' ? 'If an account exists for this email, password reset instructions will be sent.'
        : 'Account created. Please check your email to confirm your account before signing in.');
    } finally { setPending(false); }
  }
  return {mode,setMode,fields,setField,isPending,message,needsConfirmation,returnTo,submit};
}
export type AuthFormState = ReturnType<typeof useAuthForm>;
