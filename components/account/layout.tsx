import type {ReactNode} from 'react';
import {LogOut,Mail} from 'lucide-react';
import {AccountNavigation} from './account-navigation';
import type {AccountResponse,AccountSectionId} from '@/src/interface/account';
type Props={account:AccountResponse;navigation:{active:AccountSectionId;select:(section:AccountSectionId)=>void};
  session:{busy:boolean;signOut:()=>void};notice:string;children:ReactNode};
export function AccountLayout({account,navigation,session,notice,children}:Props){
  return <div className="mx-auto max-w-7xl">
    <section className="rounded-lg border border-black/10 bg-white p-5 shadow-panel sm:p-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <AccountIdentity profile={account.profile}/>
        <button type="button" onClick={session.signOut} disabled={session.busy} className="inline-flex h-11 items-center justify-center gap-2 rounded border border-black/10 px-4 text-sm font-black text-ink hover:border-ink disabled:text-steel">
          <LogOut className="h-4 w-4"/>Sign out
        </button>
      </div>
      <AccountNavigation activeSection={navigation.active} setActiveSection={navigation.select}/>
    </section>
    {notice?<div role="status" className="mt-5 rounded-lg border border-black/10 bg-white p-4 text-sm font-bold text-steel shadow-sm">{notice}</div>:null}
    {children}
  </div>;
}
function AccountIdentity({profile}:{profile:AccountResponse['profile']}){
  return <div className="flex items-center gap-4">
    <div className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-ink text-xl font-black text-white">{(profile.name??profile.email).slice(0,1).toUpperCase()}</div>
    <div className="min-w-0">
      <h2 className="mt-1 text-3xl font-black">{profile.name||'NexAuto Customer'}</h2>
      <p className="mt-1 flex items-start gap-2 break-all text-sm font-medium text-steel"><Mail className="mt-0.5 h-4 w-4 shrink-0"/>{profile.email}</p>
    </div>
  </div>;
}
