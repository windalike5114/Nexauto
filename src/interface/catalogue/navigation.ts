import { z } from 'zod';

export type CataloguePaginationState = { key: string; page: number };
const pagination = z.object({ key: z.string(), page: z.number().int().min(1).max(10000) });
const historyRecord = z.record(z.string(), z.unknown());
const historyPagination = z.object({ nexautoCataloguePage: pagination });

export function catalogueLocationPage(value: unknown): number {
  const parsed = pagination.shape.page.safeParse(typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value);
  return parsed.success ? parsed.data : 1;
}

export function cataloguePaginationHref(search: string, page: number, pathname = '/shop') {
  const next = new URLSearchParams(search);
  const boundedPage = catalogueLocationPage(page);
  if (boundedPage === 1) next.delete('page');
  else next.set('page', String(boundedPage));
  return pathname + (next.size ? '?' + next : '');
}

export function readCataloguePagination(state: unknown, key: string): CataloguePaginationState {
  const parsed = historyPagination.safeParse(state);
  return parsed.success && parsed.data.nexautoCataloguePage.key === key
    ? parsed.data.nexautoCataloguePage : { key, page: 1 };
}

export function catalogueHistoryState(previous: unknown, value: CataloguePaginationState, isNavigation = false) {
  const parsed = historyRecord.safeParse(previous);
  const state: Record<string, unknown> = { ...(parsed.success ? parsed.data : {}), nexautoCataloguePage: value };
  // Next must update URL subscriptions when a filter changes through pushState.
  if (isNavigation) {
    delete state.__NA;
    delete state._N;
  }
  return state;
}

export function catalogueNavigationHref(search: string, fit: boolean, changes: Record<string, string | null>, pathname = '/shop') {
  const next = new URLSearchParams(search);
  next.delete('page');
  if (fit) next.set('fit', 'vehicle');
  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  return pathname + (next.size ? '?' + next : '');
}
