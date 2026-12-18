'use client';
import { useCallback,useEffect,useRef,useState } from 'react';
import { requestAccount,type AccountResponse } from '@/src/interface/account';
import {requestAuthSession,type AuthSession} from '@/src/interface/auth';

export function useAccountData() {
  const [account,setAccount] = useState<AccountResponse | null>(null),[isChecking,setChecking] = useState(true),[error,setError] = useState('');
  const [session,setSession]=useState<AuthSession|null>(null);
  const revision = useRef(0),isMounted = useRef(false);
  const invalidate = useCallback(() => { revision.current++; },[]);
  const refresh = useCallback(async () => {
    const current = ++revision.current;
    const [result,identity]=await Promise.all([requestAccount(),requestAuthSession()]);
    if (!isMounted.current || current !== revision.current) return;
    setSession(identity.ok?identity.value:null);
    if(identity.ok&&identity.value&&!identity.value.emailVerified){setAccount(null);setError('');}
    else if (result.ok) { setAccount(result.value); setError(''); }
    else setError(result.error.message);
    setChecking(false);
  },[]);
  const signedOut = useCallback(() => { invalidate(); setAccount(null);setSession(null); setChecking(false); },[invalidate]);
  useEffect(() => {
    isMounted.current = true; void refresh();
    const visible = () => { if (document.visibilityState === 'visible') void refresh(); };
    const storage = (event: StorageEvent) => { if (event.key === 'nexauto:auth-changed') void refresh(); };
    window.addEventListener('focus',visible); document.addEventListener('visibilitychange',visible);
    window.addEventListener('storage',storage);
    return () => { isMounted.current = false; invalidate(); window.removeEventListener('focus',visible);
      document.removeEventListener('visibilitychange',visible); window.removeEventListener('storage',storage); };
  },[refresh,invalidate]);
  return {account,session,isChecking,error,refresh,signedOut};
}
