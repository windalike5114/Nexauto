import { authErrorCode, type AuthErrorCode } from '../../domain/auth';

const MESSAGES: Record<AuthErrorCode,string> = {
  AUTH_RATE_LIMITED: 'Too many attempts. Please wait a moment before trying again.',
  AUTH_CREDENTIALS: 'Email or password is incorrect.',
  AUTH_UNCONFIRMED: 'Please confirm your email address before signing in.',
  AUTH_EXISTS: 'If this email already has an account, please sign in or use Forgot Password.',
  AUTH_WEAK_PASSWORD: 'Password is too weak. Please choose a longer password.',
  AUTH_EMAIL: 'Enter a valid email address.',
  AUTH_EMAIL_DELIVERY: 'We could not send the confirmation email right now. Please try again later.',
  AUTH_UNAVAILABLE: 'We could not complete that request. Please try again.',
};
export function authErrorMessage(code: AuthErrorCode) { return MESSAGES[code]; }
export function getSafeAuthErrorMessage(error: unknown, fallback = MESSAGES.AUTH_UNAVAILABLE) {
  const code = authErrorCode(error);
  return code === 'AUTH_UNAVAILABLE' ? fallback : MESSAGES[code];
}
