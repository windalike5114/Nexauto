'use client';
import { useState } from 'react';
import type { AccountMode,AccountResponse,AccountSectionId } from '@/src/interface/account';
import { publishAuthChange,requestAuthentication,type AuthContinuation } from '@/src/interface/auth';
import { AuthenticationForm } from '../auth/form';
import { useAuthForm } from '../auth/use-auth-form';
import { AccountLoading } from './account-loading';
import { AccountLayout } from './layout';
import { AccountAddresses } from '../account-addresses';
import { AccountDashboard } from './dashboard';
import { OrdersSection } from './orders-section';
import { RewardsSection } from './rewards-section';
import { AccountGarage } from './garage';
import { AccountSettingsForm } from './settings-form';
import { useAccountData } from './use-account-data';
import { useAccountSettings } from './use-account-settings';
import { useGarageActions } from './vehicle-actions';
import {PendingVerification} from './pending-verification';

export function AccountPageContent({initialMode='sign-in',returnTo='/account'}: {initialMode?: AccountMode;returnTo?:AuthContinuation}) {
  const data = useAccountData();
  async function signedIn(){if(returnTo==='/checkout')window.location.assign('/checkout');else await data.refresh();}
  const auth = useAuthForm(initialMode,signedIn,{},returnTo);
  const [section,setSection] = useState<AccountSectionId>('dashboard'),[message,setMessage] = useState(''),[isSigningOut,setSigningOut] = useState(false);
  const settings = useAccountSettings(data.account,data.refresh,setMessage),vehicles = useGarageActions(data.account?.user.id??'',data.refresh,setMessage);
  async function signOut() {
    if (isSigningOut) return;
    setSigningOut(true);
    try {
      const result = await requestAuthentication({action:'sign-out'});
      if (!result.ok) { setMessage(result.error.message); return; }
      data.signedOut(); publishAuthChange();
    } finally { setSigningOut(false); }
  }
  if (data.isChecking) return <AccountLoading/>;
  if(data.session&&!data.session.emailVerified)return <PendingVerification session={data.session} returnTo={returnTo} refresh={data.refresh} signOut={signOut} busy={isSigningOut} notice={message||data.error}/>;
  if (!data.account) return <>
    {data.error ? <p role="alert" className="mb-4 text-center text-sm font-bold text-signal">{data.error} <button onClick={() => void data.refresh()} className="underline">Retry</button></p> : null}
    <AuthenticationForm state={auth}/>
  </>;
  return <AccountLayout account={data.account} navigation={{active:section,select:setSection}} session={{busy:isSigningOut||settings.isPending,signOut}} notice={message||data.error||auth.message}>
    <AccountSections account={data.account} section={section} setSection={setSection} vehicles={vehicles} settings={settings}/>
  </AccountLayout>;
}

type SectionsProps = { account: AccountResponse;section: AccountSectionId;setSection: (value: AccountSectionId) => void;
  vehicles: ReturnType<typeof useGarageActions>;settings: ReturnType<typeof useAccountSettings> };
function AccountSections({account,section,setSection,vehicles,settings}: SectionsProps) {
  switch (section) {
    case 'dashboard': return <AccountDashboard account={account} select={setSection} garage={vehicles}/>;
    case 'orders': return <OrdersSection key={account.user.id} orders={account.orders} userId={account.user.id}/>;
    case 'rewards': return <RewardsSection reward={account.rewards.welcome}/>;
    case 'vehicles': return <AccountGarage key={account.user.id} vehicles={account.vehicles} actions={vehicles}/>;
    case 'addresses': return <AccountAddresses key={account.user.id} email={account.profile.email} userId={account.user.id}/>;
    case 'settings': return <AccountSettingsForm email={account.profile.email} state={settings}/>;
  }
}
