import {createHash} from 'node:crypto';
import {isIP} from 'node:net';
import {z} from 'zod';
import type {CapiContext, CapiEligibility} from '../../domain/meta-capi';
import {capiContextSchema} from './schema';

export function requestCapiEligibility(request: Request, enabled: boolean, context: CapiContext | null, defaultAllowed = false): CapiEligibility {
  if (!enabled) return 'disabled';
  if (request.headers.get('dnt') === '1' || request.headers.get('sec-gpc') === '1') return 'privacy_signal';
  const consent = request.headers.get('cookie')?.split(';').map(value => value.trim());
  if (consent?.includes('nexauto-ad-consent=denied')) return 'declined';
  if (!consent?.includes('nexauto-ad-consent=granted') &&
    !(defaultAllowed && consent?.includes('nexauto-ad-consent=default'))) return 'missing';
  return context ? 'permitted' : 'invalid_context';
}

export function requestCapiContext(request: Request, address?: string, defaultAllowed = false): CapiContext | null {
  const cookies = new Map(request.headers.get('cookie')?.split(';').map(value => {
    const at = value.indexOf('=');
    return [value.slice(0, at).trim(), value.slice(at + 1).trim()];
  }));
  const choice = cookies.get('nexauto-ad-consent');
  if ((choice !== 'granted' && !(choice === 'default' && defaultAllowed)) || request.headers.get('dnt') === '1' ||
    request.headers.get('sec-gpc') === '1') return null;
  const peer = address ?? request.headers.get('x-forwarded-for')?.trim() ?? '';
  const cookieId = z.string().regex(/^fb\.\d\.\d{13}\.[A-Za-z0-9_-]{1,500}$/);
  const fbp = cookieId.safeParse(cookies.get('_fbp')).data;
  const fbc = cookieId.safeParse(cookies.get('_fbc')).data;
  const context = capiContextSchema.safeParse({basis: choice === 'default' ? 'nz_default' : 'explicit', user: {
    client_user_agent: request.headers.get('user-agent')?.slice(0, 1024),
    ...(isIP(peer) ? {client_ip_address: peer} : {}),
    ...(fbp ? {fbp} : {}), ...(fbc ? {fbc} : {}),
  }});
  return context.success ? context.data : null;
}

export function capiContact(context: CapiContext, email: string | null, phone: string | null): CapiContext {
  const normalized = email?.trim().toLowerCase();
  const digits = phone?.replace(/[^0-9]/g, '').replace(/^00/, '').replace(/^0/, '64');
  const hash = (value: string) => createHash('sha256').update(value).digest('hex');
  return {...context, user: {...context.user,
    ...(normalized && z.email().safeParse(normalized).success ? {em: [hash(normalized)]} : {}),
    ...(digits && /^\d{8,15}$/.test(digits) ? {ph: [hash(digits)]} : {}),
  }};
}
