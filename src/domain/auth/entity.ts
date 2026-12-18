export type SignInInput = { email: string; password: string };
export type SignUpInput = SignInInput & { name: string | null };
export type AuthCommand =
  | { action: 'sign-in'; input: SignInInput }
  | { action: 'sign-up'; input: SignUpInput }
  | { action: 'reset-password'; input: { email: string } }
  | { action: 'resend-confirmation' }
  | { action: 'update'; input: { name: string; password?: string } }
  | { action: 'sign-out' };
export type AuthOutcome = 'signed-in' | 'confirmation-required' | 'confirmation-sent' | 'reset-sent' | 'updated' | 'signed-out';
export type AuthErrorCode = 'AUTH_RATE_LIMITED' | 'AUTH_CREDENTIALS' | 'AUTH_UNCONFIRMED' | 'AUTH_EXISTS' | 'AUTH_WEAK_PASSWORD' | 'AUTH_EMAIL' | 'AUTH_EMAIL_DELIVERY' | 'AUTH_UNAVAILABLE';
export type AuthError = { code: AuthErrorCode };

export interface AuthRepository {
  signIn(input: SignInInput): Promise<void>;
  signUp(input: SignUpInput): Promise<{ signedIn: boolean }>;
  reset(email: string): Promise<void>;
  resendConfirmation():Promise<void>;
  update(input: { name: string; password?: string }): Promise<void>;
  signOut(): Promise<void>;
}
