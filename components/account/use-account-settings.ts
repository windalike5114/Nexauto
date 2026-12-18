'use client';
import { useEffect,useState,type FormEvent } from 'react';
import { requestAuthentication } from '@/src/interface/auth';
import type { AccountResponse } from '@/src/interface/account';

export function useAccountSettings(account: AccountResponse | null,refresh: () => Promise<void>,message: (value: string) => void) {
  const [name,setName] = useState(''),[password,setPassword] = useState(''),[newsletter,setNewsletter] = useState(true),[isPending,setPending] = useState(false);
  useEffect(() => {
    if (!account) return;
    setName(account.profile.name ?? '');
    try { const stored = window.localStorage.getItem('nexauto-newsletter-' + account.profile.email); setNewsletter(stored ? stored === 'true' : true); }
    catch { setNewsletter(true); }
  },[account]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!account || isPending) return;
    setPending(true); message('');
    try {
      const result = await requestAuthentication({action:'update',input:{name,...(password ? {password} : {})}});
      if (!result.ok) { message(result.error.message); return; }
      try { window.localStorage.setItem('nexauto-newsletter-' + account.profile.email,String(newsletter)); } catch { /* Account changes remain saved if local preferences are unavailable. */ }
      setPassword(''); message('Account settings saved.'); await refresh();
    } finally { setPending(false); }
  }
  return {name,setName,password,setPassword,newsletter,setNewsletter,isPending,submit};
}
