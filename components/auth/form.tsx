import { LogIn,UserPlus } from 'lucide-react';
import { TextField } from '../forms/text-field';
import type { AuthFormState } from './use-auth-form';
import Link from 'next/link';

export function AuthenticationForm({state,registrationOnly=false}: {state: AuthFormState;registrationOnly?: boolean}) {
  const {mode,setMode,isPending,message,submit} = state;
  return <div className="mx-auto max-w-md rounded-lg border border-black/10 bg-white p-6 shadow-panel">
    {mode==='reset-password'?<h2 className="text-xl font-black">Reset password</h2>:!registrationOnly ? <div className="grid grid-cols-2 rounded border border-black/10 bg-zinc-50 p-1">
      <button type="button" aria-pressed={mode==='sign-in'} onClick={() => setMode('sign-in')} className={`inline-flex h-10 items-center justify-center gap-2 rounded text-sm font-black ${mode === 'sign-in' ? 'bg-ink text-white' : 'text-steel'}`}><LogIn className="h-4 w-4"/>Sign in</button>
      <button type="button" aria-pressed={mode==='sign-up'} onClick={() => setMode('sign-up')} className={`inline-flex h-10 items-center justify-center gap-2 rounded text-sm font-black ${mode === 'sign-up' ? 'bg-ink text-white' : 'text-steel'}`}><UserPlus className="h-4 w-4"/>Create account</button>
    </div> : <h2 className="font-black text-ink">Create an Account</h2>}
    <form onSubmit={submit} className="mt-6 space-y-4">
      <AuthenticationFields state={state}/>
      <button type="submit" disabled={isPending} className="h-12 w-full rounded bg-signal px-5 font-black text-white hover:bg-red-700 disabled:bg-zinc-300">
        {isPending ? 'Working...' : mode === 'reset-password' ? 'Send reset link' : mode === 'sign-in' ? 'Sign in' : 'Create account'}
      </button>
    </form>
    {!registrationOnly ? <div className="mt-4 flex justify-center">
      <button type="button" onClick={() => setMode(mode === 'reset-password' ? 'sign-in' : 'reset-password')} className="text-sm font-black text-steel hover:text-ink">
        {mode === 'reset-password' ? 'Back to sign in' : 'Forgot password?'}
      </button>
    </div> : null}
    {message ? <p role="status" className={state.needsConfirmation
      ? 'mt-4 rounded border border-emerald-200 bg-emerald-50 p-3 text-sm font-bold leading-6 text-emerald-900'
      : 'mt-4 rounded bg-zinc-50 p-3 text-sm font-bold text-steel'}>{message}</p> : null}
    {!registrationOnly&&(state.returnTo==='/checkout'||state.needsConfirmation)?<Link href="/checkout" className="mt-5 flex h-12 items-center justify-center rounded border border-black/20 font-black text-ink">Continue checkout as guest</Link>:null}
  </div>;
}

function AuthenticationFields({state}: {state: AuthFormState}) {
  const {mode,fields,setField} = state;
  return <>
    {mode === 'sign-up' ? <TextField id="name" label="Name" value={fields.name} onChange={value => setField('name',value)} autoComplete="name"/> : null}
    <TextField id="email" label="Email" type="email" value={fields.email} onChange={value => setField('email',value)} required autoComplete="email"/>
    {mode !== 'reset-password' ? <TextField id="password" label="Password" type="password" value={fields.password}
      onChange={value => setField('password',value)} required minLength={6} autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}/> : null}
    {mode === 'sign-up' ? <TextField id="confirm-password" label="Confirm password" type="password" value={fields.confirmPassword}
      onChange={value => setField('confirmPassword',value)} required minLength={6} autoComplete="new-password"/> : null}
  </>;
}
