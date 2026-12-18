import Link from 'next/link';
import type {ReactNode} from 'react';
import {Store} from 'lucide-react';
import {AdminNavigation, adminSectionTitle} from './navigation';

export function AdminWorkspace({active, title, children, actions}: {
  active: string; title?: string; children: ReactNode; actions?: ReactNode;
}) {
  return <main className="min-h-screen bg-[#F6F7F9] text-ink">
    <div className="mx-auto max-w-[1600px] lg:grid lg:grid-cols-[215px_minmax(0,1fr)]">
      <AdminNavigation active={active} />
      <div className="min-w-0 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-black/10 pb-4">
          <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{title ?? adminSectionTitle(active)}</h1>
          <div className="flex flex-wrap items-center gap-2">
            {actions}
            <Link href="/" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-black/15 bg-white px-3 text-sm font-semibold hover:border-ink">
              <Store aria-hidden className="h-4 w-4" /> View store
            </Link>
          </div>
        </header>
        {children}
      </div>
    </div>
  </main>;
}
