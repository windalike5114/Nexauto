import {Check} from 'lucide-react';
import type {ReactNode} from 'react';

type Props = {number: number; title: string; summary?: string; active: boolean; complete: boolean;
  disabled: boolean; edit: () => void; children: ReactNode};

export function CheckoutStep({number, title, summary, active, complete, disabled, edit, children}: Props) {
  return <section aria-labelledby={`checkout-step-${number}`} className="overflow-hidden rounded-xl border border-black/10 bg-white shadow-sm">
    <header className="flex min-h-20 items-center gap-3 px-5 py-5 sm:px-7">
      <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${active || complete ? 'bg-ink text-white' : 'bg-zinc-100 text-steel'}`}>
        {complete && !active ? <Check className="h-4 w-4"/> : number}
      </span>
      <div className="min-w-0 flex-1"><h2 id={`checkout-step-${number}`} tabIndex={-1} className={`text-lg font-bold outline-none ${active || complete ? 'text-ink' : 'text-steel'}`}>{title}</h2>
        {!active && summary ? <p className="mt-1 break-words text-sm text-steel">{summary}</p> : null}
      </div>
      {!active && complete ? <button type="button" disabled={disabled} onClick={edit} aria-label={`Edit ${title.toLowerCase()}`}
        className="min-h-11 shrink-0 rounded px-2 text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-signal disabled:opacity-50">Edit</button> : null}
    </header>
    {active ? <div className="border-t border-black/10 px-5 py-6 sm:px-7">{children}</div> : null}
  </section>;
}
