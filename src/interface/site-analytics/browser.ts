import {z} from 'zod';
import {analyticsPath, channelFrom, channels, safeCampaign, type BrowserEvent, type BrowserEventName} from '../../domain/site-analytics';
import {analyticsConsentKey, analyticsVisitHeader} from './handler';

const storageKey = 'nexauto-analytics-visit';
const idleMs = 60000;
const visitTimeoutMs = 30 * 60000;
const visitSchema = z.object({
  id: z.uuid(), last: z.number().finite(), channel: z.enum(channels),
  device: z.enum(['mobile', 'desktop']), campaign: z.string().nullable(),
});
type AnalyticsVisit = z.infer<typeof visitSchema>;
type Page = {id: string; path: string; visit: AnalyticsVisit};
let currentPage: Page | null = null;

function analyticsAllowed() {
  try {
    return typeof document !== 'undefined' && navigator.doNotTrack !== '1' &&
      !('globalPrivacyControl' in navigator && navigator.globalPrivacyControl === true) &&
      !document.cookie.split(';').some(value => value.trim() === `${analyticsConsentKey}=denied`);
  } catch {
    return false;
  }
}

function newVisit(now: number): AnalyticsVisit {
  const parameters = new URL(location.href).searchParams;
  return {
    id: crypto.randomUUID(), last: now,
    device: matchMedia('(max-width: 767px)').matches ? 'mobile' : 'desktop',
    channel: channelFrom(parameters.get('utm_source'), document.referrer ? new URL(document.referrer).hostname : ''),
    campaign: safeCampaign(parameters.get('utm_campaign')),
  };
}

function visit(): AnalyticsVisit | null {
  if (!analyticsAllowed()) return null;
  try {
    const now = Date.now();
    const saved = visitSchema.safeParse(JSON.parse(sessionStorage.getItem(storageKey) ?? 'null'));
    const value = saved.success && now >= saved.data.last && now - saved.data.last < visitTimeoutMs
      ? {...saved.data, last: now} : newVisit(now);
    sessionStorage.setItem(storageKey, JSON.stringify(value));
    return value;
  } catch {
    return null;
  }
}

function send(page: Page, name: BrowserEventName, detail: Pick<BrowserEvent, 'seconds'> = {}) {
  if (!analyticsAllowed()) return;
  if (!globalThis.crypto?.randomUUID) return;
  const event: BrowserEvent = {
    id: crypto.randomUUID(), visitId: page.visit.id, pageId: page.id, path: page.path,
    name, channel: page.visit.channel, device: page.visit.device, campaign: page.visit.campaign ?? undefined, ...detail,
  };
  void fetch('/api/site-analytics', {
    method: 'POST', headers: {'Content-Type': 'application/json'}, keepalive: true, body: JSON.stringify(event),
  }).catch(() => { /* Optional analytics never blocks navigation or checkout. */ });
}

function pageFor(path: string) {
  const selected = visit();
  if (!selected || !globalThis.crypto?.randomUUID) return null;
  if (currentPage?.path === path && currentPage.visit.id === selected.id) return currentPage;
  const page = {id: crypto.randomUUID(), path, visit: selected};
  currentPage = page;
  send(page, 'page_view');
  if (path === '/checkout/cancel') send(page, 'checkout_returned');
  return page;
}

export function trackSiteEvent(name: Exclude<BrowserEventName, 'page_view' | 'page_active' | 'checkout_returned' | 'exit_feedback'>) {
  if (typeof location === 'undefined') return;
  const path = analyticsPath(location.pathname);
  const page = path ? pageFor(path) : null;
  if (page) send(page, name);
}

export function checkoutAnalyticsHeaders(): Record<string, string> {
  if (typeof location === 'undefined' || !analyticsAllowed()) return {};
  const page = pageFor('/checkout');
  return page ? {[analyticsVisitHeader]: page.visit.id} : {};
}

export function observeAnalyticsPage(pathname: string) {
  const path = analyticsPath(pathname);
  if (!path) {
    currentPage = null;
    return;
  }
  const page = pageFor(path);
  if (page) return watchPage(page);
}

function watchPage(initial: Page) {
  let page = initial;
  let last = performance.now();
  let interaction = last;
  let visible = document.visibilityState === 'visible';
  let remainingMs = 0;
  function flush() {
    const now = performance.now();
    if (visible) remainingMs += Math.max(0, Math.min(now - last, interaction + idleMs - last, 30000));
    last = now;
    const seconds = Math.min(30, Math.floor(remainingMs / 1000));
    if (seconds < 1) return;
    remainingMs -= seconds * 1000;
    send(page, 'page_active', {seconds});
  }
  function interact() {
    if (performance.now() - interaction < 1000) return;
    flush();
    interaction = performance.now();
    const next = pageFor(page.path);
    if (next && next.id !== page.id) {
      page = next;
      remainingMs = 0;
    }
  }
  function visibility() {
    flush();
    visible = document.visibilityState === 'visible';
  }
  return watchActivity(flush, interact, visibility);
}

function watchActivity(flush: () => void, interact: () => void, visibility: () => void) {
  const events = ['pointerdown', 'keydown', 'scroll'];
  const interval = window.setInterval(flush, 15000);
  events.forEach(event => window.addEventListener(event, interact, {passive: true}));
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pagehide', flush);
  return () => {
    flush();
    window.clearInterval(interval);
    events.forEach(event => window.removeEventListener(event, interact));
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('pagehide', flush);
  };
}
