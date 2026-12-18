import Link from "next/link";
import {buildPageHref, type AdminOrderListPagination} from '@/src/interface/admin';
import type {AdminOrderListQuery} from '@/lib/domain/admin';
import {appRoute} from '@/src/interface/navigation';
import {LinkFeedback} from '@/components/admin/interaction';


export function AdminOrderPagination({ pagination, query }: { pagination: AdminOrderListPagination; query: AdminOrderListQuery }) {
  return (
    <nav aria-label="Order pages" className="flex flex-col gap-3 rounded-xl border border-black/10 bg-white p-4 text-sm font-bold text-steel sm:flex-row sm:items-center sm:justify-between">
      <p>
        Page {pagination.page} of {pagination.totalPages} · {pagination.totalItems} orders
      </p>
      <div className="flex gap-2">
        <PageLink disabled={!pagination.hasPreviousPage} href={buildPageHref(query, pagination.page - 1)}>
          Previous
        </PageLink>
        <PageLink disabled={!pagination.hasNextPage} href={buildPageHref(query, pagination.page + 1)}>
          Next
        </PageLink>
      </div>
    </nav>
  );
}

function PageLink({ disabled, href, children }: { disabled: boolean; href: string; children: React.ReactNode }) {
  if (disabled) {
    return <span aria-disabled="true" className="inline-flex h-11 items-center rounded border border-black/10 bg-zinc-50 px-4 text-steel/60">{children}</span>;
  }

  return (
    <Link href={appRoute(`${href}#order-results`)} className="inline-flex h-11 items-center gap-2 rounded border border-black/10 bg-white px-4 font-black text-ink hover:border-ink focus-visible:outline-2 focus-visible:outline-signal">
      {children}<LinkFeedback/>
    </Link>
  );
}
