import { authErrorCode, type AuthCommand, type AuthError, type AuthOutcome, type AuthRepository } from '../../domain/auth';
import type { Result } from '../../domain/result';

export function makeAuthenticate(repository: AuthRepository) {
  return async (command: AuthCommand): Promise<Result<AuthOutcome, AuthError>> => {
    try {
      switch (command.action) {
        case 'sign-in':
          await repository.signIn(command.input);
          return { ok: true, value: 'signed-in' };
        case 'sign-up': {
          const result = await repository.signUp(command.input);
          return { ok: true, value: result.signedIn ? 'signed-in' : 'confirmation-required' };
        }
        case 'reset-password':
          await repository.reset(command.input.email);
          return { ok: true, value: 'reset-sent' };
        case 'resend-confirmation':
          await repository.resendConfirmation();
          return {ok:true,value:'confirmation-sent'};
        case 'update':
          await repository.update(command.input);
          return { ok: true, value: 'updated' };
        case 'sign-out':
          await repository.signOut();
          return { ok: true, value: 'signed-out' };
      }
    } catch (error) {
      return { ok: false, error: { code: authErrorCode(error) } };
    }
  };
}
