import {publicMarketingPath} from '../marketing';

export const browserEventNames: [
  'page_view', 'page_active', 'vehicle_selected', 'add_to_cart', 'remove_from_cart', 'checkout_started',
  'address_invalid', 'coupon_applied', 'coupon_failed', 'checkout_connection_error',
  'checkout_returned', 'exit_feedback',
] = [
  'page_view', 'page_active', 'vehicle_selected', 'add_to_cart', 'remove_from_cart', 'checkout_started',
  'address_invalid', 'coupon_applied', 'coupon_failed', 'checkout_connection_error',
  'checkout_returned', 'exit_feedback',
];
export const feedbackReasons: ['fitment', 'price', 'delivery', 'payment', 'later', 'other'] =
  ['fitment', 'price', 'delivery', 'payment', 'later', 'other'];
export const channels: ['facebook', 'instagram', 'google', 'email', 'direct', 'other'] =
  ['facebook', 'instagram', 'google', 'email', 'direct', 'other'];
export type Channel = typeof channels[number];
export type BrowserEventName = typeof browserEventNames[number];
export type FeedbackReason = typeof feedbackReasons[number];
export type BrowserEvent = {
  id: string;
  visitId: string;
  pageId: string;
  name: BrowserEventName;
  path: string;
  channel: Channel;
  device: 'mobile' | 'desktop';
  campaign?: string | undefined;
  seconds?: number | undefined;
  reason?: FeedbackReason | undefined;
};
export type CheckoutEvent = {
  id: string;
  visitId: string | null;
  name: 'checkout_submitted' | 'checkout_error' | 'payment_session_created' |
    'payment_failed' | 'payment_expired' | 'payment_processing' | 'payment_succeeded' | 'payment_sync_error';
  orderId: string | null;
  reason: string | null;
  occurredAt?: string;
};
export type AnalyticsCounts = {
  visits: number; products: number; carts: number; checkout: number; handedOff: number; paid: number;
};
export type AnalyticsOverview = {
  funnel: AnalyticsCounts;
  sources: (AnalyticsCounts & {channel: Channel; device: 'mobile' | 'desktop'; campaign: string | null})[];
  pages: {path: string; views: number; activeSeconds: number}[];
  events: {name: string; count: number}[];
  feedback: {reason: FeedbackReason; count: number}[];
  visits: {visitId: string; startedAt: string; path: string; channel: Channel; device: 'mobile' | 'desktop'}[];
  checkouts: {orders: number; paid: number; open: number; expired: number; errors: number; failures: number};
  recent: {
    orderId: string | null; visitId: string | null; orderNumber: string | null; total: number | null;
    createdAt: string; status: string; reason: string | null;
  }[];
};
export type VisitTimeline = {
  startedAt: string; channel: Channel; device: 'mobile' | 'desktop'; campaign: string | null;
  path: {pageId: string; path: string; viewedAt: string; activeSeconds: number}[];
  timeline: {name: string; at: string; path: string | null; reason: string | null; orderId: string | null}[];
};
export interface SiteAnalyticsRepository {
  recordBrowser(event: BrowserEvent): Promise<void>;
  recordCheckout(event: CheckoutEvent): Promise<void>;
  overview(days: 7 | 30): Promise<AnalyticsOverview>;
  visit(id: string): Promise<VisitTimeline | null>;
}

export function analyticsPath(path: string) {
  if (path === '/checkout' || path === '/checkout/cancel' || path === '/faq' ||
    /^\/blog(?:\/[a-z0-9-]{1,90})?$/.test(path)) return path;
  if (path === '/products' || /^\/products\/[A-Za-z0-9_-]+$/.test(path)) return '/products';
  return publicMarketingPath(path);
}

export function channelFrom(source: string | null, referrerHost: string): Channel {
  const origin = source?.toLowerCase() || referrerHost.toLowerCase();
  if (/^(?:fb|facebook|(?:[a-z0-9-]+\.)*facebook\.com)$/.test(origin)) return 'facebook';
  if (/^(?:ig|instagram|(?:[a-z0-9-]+\.)*instagram\.com)$/.test(origin)) return 'instagram';
  if (/^(?:google|(?:www\.)?google\.(?:com|co\.nz|com\.au))$/.test(origin)) return 'google';
  if (origin === 'email' || origin === 'newsletter') return 'email';
  return origin && !/^(?:www\.)?nexautoparts\.co\.nz$/.test(origin) ? 'other' : 'direct';
}

export function safeCampaign(value: string | null) {
  return /^(?:(?:bf2026|spring|summer|winter|autumn|sale|promo|retargeting|wipers|filters|brakes)(?:[-_][a-z0-9-]{1,24})?|black[-_]friday[-_]2026)$/.test(value ?? '') ? value : null;
}

export function checkoutFailureCategory(value: unknown) {
  switch (value) {
    case 'CHECKOUT_CONFLICT':
    case 'CHECKOUT_RECOVERY_REQUIRED':
    case 'CHECKOUT_SESSION_REQUIRED':
    case 'INVENTORY_UNAVAILABLE':
    case 'INVENTORY_NOT_CONFIGURED':
    case 'WELCOME_COUPON_UNAVAILABLE':
    case 'COUPON_INVALID':
    case 'PRODUCT_UNAVAILABLE':
    case 'PAYMENT_SESSION_CREATION_FAILED':
      return value;
    default:
      return 'CHECKOUT_UNAVAILABLE';
  }
}
