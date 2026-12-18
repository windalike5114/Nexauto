import type { Result } from '../../domain/result';
// Legacy controllers still signal failure by exception; use cases retain Result.
export function resultValue<T, E extends {
    code: string;
}>(result: Result<T, E>): T {
    if (result.ok)
        return result.value;
    throw new Error(result.error.code);
}
