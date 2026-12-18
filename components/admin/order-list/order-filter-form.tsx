'use client';

import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useTransition, type FormEvent, type ReactNode} from 'react';
import {appRoute} from '@/src/interface/navigation';
import {adminOrdersHref} from '@/src/interface/admin';
import {LinkFeedback} from '@/components/admin/interaction';

export function OrderFilterForm({children}: {children: ReactNode}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (typeof value === 'string' && value.trim()) params.set(key, value);
    }
    startTransition(() => router.push(appRoute(`/admin?${params}#order-results`)));
  }

  return <form action="/admin" onSubmit={apply} aria-busy={pending} className="rounded-xl border border-black/10 bg-white p-4">
    <fieldset disabled={pending} className="grid min-w-0 gap-4 disabled:opacity-75">
      {children}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" className="min-h-11 rounded bg-ink px-5 text-sm font-bold text-white hover:bg-black focus-visible:outline-2 focus-visible:outline-signal">
          {pending ? 'Updating…' : 'Apply filters'}
        </button>
        {pending ? <span aria-disabled="true" className="inline-flex min-h-11 items-center rounded border border-black/15 px-4 text-sm font-bold text-steel">Clear filters</span> :
          <Link href={adminOrdersHref} onClick={event => {
            if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) event.currentTarget.closest('form')?.reset();
          }} className="inline-flex min-h-11 items-center gap-2 rounded border border-black/15 px-4 text-sm font-bold text-steel hover:border-ink focus-visible:outline-2 focus-visible:outline-signal">
            Clear filters<LinkFeedback/>
          </Link>}
      </div>
    </fieldset>
    <span role="status" className="sr-only">{pending ? 'Updating order results' : ''}</span>
  </form>;
}
