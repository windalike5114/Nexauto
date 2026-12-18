export type CapiEventName = 'Purchase' | 'InitiateCheckout' | 'AddToCart' | 'ViewContent' | 'FitmentMatched' | 'PageView';

export type CapiUserData = {
  client_user_agent: string;
  client_ip_address?: string;
  fbp?: string;
  fbc?: string;
  em?: string[];
  ph?: string[];
};

export type CapiContext = {user: CapiUserData; contentIds?: string[]; basis?: 'explicit' | 'nz_default'};
export type CapiEligibility = 'permitted' | 'declined' | 'missing' | 'privacy_signal' | 'disabled' | 'invalid_context' | 'unknown';
export type CapiEvent = {
  event_name: CapiEventName;
  event_id: string;
  event_time: number;
  event_source_url: string;
  action_source: 'website';
  user_data: CapiUserData;
  custom_data: {value?: number; currency?: 'NZD'; content_ids?: string[]; content_category?: string; match_count?: number};
};
export type CapiDelivery = {
  event: CapiEvent; lease: string; attempts: number;
};
export type CapiSendResult =
  | {ok: true}
  | {ok: false; code: string; retryable: boolean};
export interface CapiRepository {
  saveContext(orderId: string, context: CapiContext | null, eligibility?: CapiEligibility): Promise<void>;
  context(orderId: string): Promise<CapiContext | null>;
  enqueue(event: CapiEvent, orderId?: string): Promise<void>;
  claim(limit: number): Promise<CapiDelivery[]>;
  finish(delivery: CapiDelivery, result: CapiSendResult, retryAt: number | null): Promise<void>;
}
export interface CapiGateway {
  send(event: CapiEvent): Promise<CapiSendResult>;
}

export function capiEventIsFresh(eventTime: number, now: number) {
  return Number.isSafeInteger(eventTime) && eventTime > 0 &&
    eventTime <= Math.floor(now / 1000) + 60 && eventTime > Math.floor(now / 1000) - 47 * 3600;
}

export function capiRetryAt(attempts: number, now: number) {
  if (attempts >= 10) return null;
  return now + Math.min(3600000, 60000 * 2 ** Math.max(0, attempts - 1));
}
