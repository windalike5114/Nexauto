import type { AuthErrorCode } from './entity';

export function normalizeAuthError(error: unknown) {
  if (error && typeof error === 'object') {
    return {
      name: 'name' in error && typeof error.name === 'string' ? error.name : undefined,
      status: 'status' in error && typeof error.status === 'number' ? error.status : undefined,
      code: 'code' in error && typeof error.code === 'string' ? error.code : undefined,
      message: 'message' in error && typeof error.message === 'string' && error.message.trim() ? error.message : 'Authentication request failed.',
    };
  }
  return { message: typeof error === 'string' && error.trim() ? error : 'Authentication request failed.', status: undefined, code: undefined, name: undefined };
}

export function authErrorCode(error: unknown): AuthErrorCode {
  const value = normalizeAuthError(error), message = value.message.toLowerCase(), code = value.code?.toLowerCase() ?? '';
  if (value.status === 429 || message.includes('rate limit') || message.includes('too many')) return 'AUTH_RATE_LIMITED';
  if (message.includes('invalid login') || message.includes('invalid credentials')) return 'AUTH_CREDENTIALS';
  if (message.includes('not confirmed')) return 'AUTH_UNCONFIRMED';
  if (message.includes('already registered') || message.includes('already exists') || code.includes('user_already_exists')) return 'AUTH_EXISTS';
  if (message.includes('password') && (message.includes('weak') || message.includes('short'))) return 'AUTH_WEAK_PASSWORD';
  if (message.includes('email') && message.includes('invalid')) return 'AUTH_EMAIL';
  if (message.includes('error sending confirmation email')) return 'AUTH_EMAIL_DELIVERY';
  return 'AUTH_UNAVAILABLE';
}
