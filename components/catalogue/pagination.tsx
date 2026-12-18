import React, { Fragment, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

type Props = { label: string; page: number; totalPages: number; onChange: (page: number) => void; hrefForPage: (page: number) => string };
const BUTTON = 'inline-flex h-11 min-w-11 items-center justify-center rounded-md border px-2 text-xs font-black transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal';

export function CataloguePagination({ label, page, totalPages, onChange, hrefForPage }: Props) {
  if (totalPages <= 1) return null;
  const nearby = page <= 3 ? [2, 3, 4] : page >= totalPages - 2 ? [totalPages - 3, totalPages - 2, totalPages - 1] : [page - 1, page, page + 1];
  const pages = totalPages <= 7 ? Array.from({ length: totalPages }, (_, index) => index + 1)
    : [...new Set([1, ...nearby, totalPages])].filter(value => value > 0 && value <= totalPages).sort((a, b) => a - b);
  return <nav aria-label={label} className="flex flex-wrap items-center gap-1.5">
    {page === 1 ? <PaginationBoundary label="Previous page unavailable"><ChevronLeft aria-hidden className="h-4 w-4"/></PaginationBoundary>
      : <PaginationLink page={page - 1} label="Previous page" onChange={onChange} hrefForPage={hrefForPage}><ChevronLeft aria-hidden className="h-4 w-4"/></PaginationLink>}
    {pages.map((value, index) => <Fragment key={value}>
      {index > 0 && value - (pages[index - 1] ?? value) > 1 ? <span aria-hidden className="px-1 text-xs text-steel">…</span> : null}
      <PaginationLink page={value} label={`Page ${value}`} current={value === page} onChange={onChange} hrefForPage={hrefForPage}>{value}</PaginationLink>
    </Fragment>)}
    {page === totalPages ? <PaginationBoundary label="Next page unavailable"><ChevronRight aria-hidden className="h-4 w-4"/></PaginationBoundary>
      : <PaginationLink page={page + 1} label="Next page" onChange={onChange} hrefForPage={hrefForPage}><ChevronRight aria-hidden className="h-4 w-4"/></PaginationLink>}
  </nav>;
}

function PaginationBoundary({ label, children }: { label: string; children: ReactNode }) {
  return <span className={`${BUTTON} border-black/10 bg-white opacity-30`}><span className="sr-only">{label}</span>{children}</span>;
}

type LinkProps = Pick<Props, 'onChange' | 'hrefForPage' | 'page' | 'label'> & { current?: boolean; children: ReactNode };

function PaginationLink({ page, label, current, onChange, hrefForPage, children }: LinkProps) {
  return <a href={hrefForPage(page)} aria-label={label} aria-current={current ? 'page' : undefined}
    onClick={event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      onChange(page);
    }} className={`${BUTTON} ${current ? 'border-ink bg-ink text-white' : 'border-black/10 bg-white text-ink hover:border-black/30'}`}>{children}</a>;
}
