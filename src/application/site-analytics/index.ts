import type {BrowserEvent, CheckoutEvent, SiteAnalyticsRepository} from '../../domain/site-analytics';
import type {Result} from '../../domain/result';

export function makeSiteAnalytics(repository: SiteAnalyticsRepository, authorize: () => Promise<{ok: boolean}>) {
  return {
    browser: (event: BrowserEvent) => attempt(() => repository.recordBrowser(event)),
    checkout: (event: CheckoutEvent) => attempt(() => repository.recordCheckout(event)),
    overview: (days: 7 | 30) => read(() => repository.overview(days), authorize),
    visit: (id: string) => read(() => repository.visit(id), authorize),
  };
}

async function attempt<T>(operation: () => Promise<T>): Promise<Result<T, 'unavailable'>> {
  try {
    return {ok: true, value: await operation()};
  } catch {
    return {ok: false, error: 'unavailable'};
  }
}

async function read<T>(operation: () => Promise<T>, authorize: () => Promise<{ok: boolean}>):
Promise<Result<T, 'unavailable' | 'forbidden'>> {
  const authorization = await attempt(authorize);
  if (!authorization.ok) return authorization;
  if (!authorization.value.ok) return {ok: false, error: 'forbidden'};
  return attempt(operation);
}
