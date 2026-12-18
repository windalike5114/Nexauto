import { Settings } from 'lucide-react';
import { TextField } from '../forms/text-field';
import { Panel } from './account-ui';
import type { useAccountSettings } from './use-account-settings';

export function AccountSettingsForm({email,state}: {email: string;state: ReturnType<typeof useAccountSettings>}) {
  return <Panel title="Account Settings" icon={<Settings className="h-5 w-5"/>} className="mt-6">
    <form onSubmit={state.submit} className="grid gap-4 md:grid-cols-2">
      <TextField id="settings-name" label="Name" value={state.name} onChange={state.setName}/>
      <TextField id="settings-email" label="Email" value={email} onChange={() => undefined} disabled/>
      <TextField id="settings-password" label="Password" type="password" value={state.password} onChange={state.setPassword} minLength={6} placeholder="New password" autoComplete="new-password"/>
      <label className="flex h-12 items-center gap-3 rounded border border-black/10 px-3 md:mt-7">
        <input type="checkbox" checked={state.newsletter} onChange={event => state.setNewsletter(event.target.checked)} className="h-4 w-4 accent-red-600"/>
        <span className="text-sm font-black">Newsletter Preference</span>
      </label>
      <button type="submit" disabled={state.isPending} className="h-11 rounded bg-signal px-4 text-sm font-black text-white hover:bg-red-700 disabled:bg-zinc-300 md:col-span-2">Save Settings</button>
    </form>
  </Panel>;
}
