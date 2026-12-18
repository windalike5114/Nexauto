import { NextResponse } from 'next/server';
import type { makeConsumeQuota } from '../../application/quota';
import type { QuotaInput, QuotaDecision, QuotaFailureDetails } from '../../domain/quota';
import { createBaseHeaders } from './http';
import {unavailablePage} from './unavailable-page';

export type FitmentApiGuard = { headers: Headers; response: NextResponse | null };
export type FitmentRequestGuard = (request: Request, options?: { requestClass?: 'api' | 'page' }) => Promise<FitmentApiGuard>;
export type QuotaIdentity = { input: Omit<QuotaInput, 'requestClass'>; setCookie: string | null };
export type GuardDependencies = {
  edgeOnly?: () => boolean;
  origin(request: Request): Promise<boolean>;
  identity(request: Request): Promise<QuotaIdentity>;
  consume: ReturnType<typeof makeConsumeQuota>;
};

function response(headers: Headers, body: unknown, status: number): FitmentApiGuard {
  return { headers, response: NextResponse.json(body, { status, headers }) };
}
function decisionResponse(headers: Headers, decision: QuotaDecision): FitmentApiGuard {
  headers.set('X-Fitment-Protection', 'shared-v1');
  headers.set('RateLimit-Policy', `${decision.limit};w=60`);
  headers.set('RateLimit', `limit=${decision.limit}, remaining=${decision.remaining}, reset=${decision.resetAfterSeconds}`);
  headers.set('X-Vehicle-Quota', `limit=${decision.vehicleLimit}, remaining=${decision.vehicleRemaining}, window=900`);
  headers.set('X-Vehicle-Daily-Quota', `limit=${decision.dailyVehicleLimit}, remaining=${decision.dailyVehicleRemaining}, window=86400`);
  if (decision.allowed) return { headers, response: null };
  headers.set('Retry-After', String(decision.retryAfterSeconds));
  const vehicle = decision.reason === 'vehicle_quota';
  return response(headers, {
    error: vehicle ? 'You have checked many different vehicles. Please try again after the indicated wait. Your cart is unchanged.' : 'Too many fitment requests. Please try again shortly.',
    code: vehicle ? 'VEHICLE_QUOTA_EXCEEDED' : 'FITMENT_RATE_LIMITED',
  }, 429);
}
function unavailable(headers: Headers, stage: string, requestClass: 'api' | 'page', error: unknown, diagnostic?: QuotaFailureDetails) {
  const known = ['Trusted network identity unavailable', 'Shared quota signing is not configured', 'Shared quota storage unavailable', 'Invalid shared quota result'];
  console.error(JSON.stringify({ event: 'fitment_quota_unavailable', stage, requestClass,
    category: error instanceof Error && known.includes(error.message) ? error.message : 'runtime-error',
    errorType: error instanceof Error ? error.name : 'unknown', ...(diagnostic ? {diagnostic} : {}) }));
  headers.set('Retry-After', '10');
  if (requestClass === 'page') {
    headers.set('Content-Type', 'text/html; charset=utf-8');
    headers.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'");
    return {headers, response: new NextResponse(unavailablePage(), {status: 503, headers})};
  }
  return response(headers, { error: 'Vehicle lookup is temporarily unavailable. Please try again shortly. Your cart is unchanged.', code: 'FITMENT_QUOTA_UNAVAILABLE' }, 503);
}
async function consumeRequest(request: Request, deps: GuardDependencies, headers: Headers, requestClass: 'api' | 'page') {
  let stage = 'configuration';
  try {
    if (!await deps.origin(request)) {
      if (requestClass === 'page') return { headers, response: NextResponse.redirect(new URL(new URL(request.url).pathname + new URL(request.url).search, 'https://nexautoparts.co.nz'), 308) };
      return response(headers, { error: 'Please use nexautoparts.co.nz for vehicle lookups.' }, 403);
    }
    if (deps.edgeOnly?.()) return { headers, response: null };
    stage = 'identity';
    const identity = await deps.identity(request);
    if (identity.setCookie) headers.append('Set-Cookie', identity.setCookie);
    if (new URL(request.url).hostname.endsWith('.vercel.app') && request.headers.has('x-nexauto-quota-verification')) {
      console.info(JSON.stringify({ event: 'fitment_quota_verification', requestClass, networkToken: identity.input.networkHash.slice(0, 16), sessionToken: identity.input.sessionHash.slice(0, 16) }));
    }
    stage = 'shared-storage';
    const result = await deps.consume({ ...identity.input, requestClass });
    if (!result.ok) return unavailable(headers, stage, requestClass, new Error('Shared quota storage unavailable'), result.diagnostic);
    return decisionResponse(headers, result.value);
  } catch (error) {
    return unavailable(headers, stage, requestClass, error);
  }
}
export function makeFitmentGuard(deps: GuardDependencies): FitmentRequestGuard {
  return async (request, options = {}) => {
    const headers = createBaseHeaders();
    const requestClass = options.requestClass ?? 'api';
    if (requestClass === 'api' && request.headers.get('sec-fetch-site') === 'cross-site') {
      return response(headers, { error: 'Cross-site fitment requests are not allowed.' }, 403);
    }
    if (request.url.length > 2048) return response(headers, { error: 'Fitment request URL is too long.' }, 414);
    return consumeRequest(request, deps, headers, requestClass);
  };
}
