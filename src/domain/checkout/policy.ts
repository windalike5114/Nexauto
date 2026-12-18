import type { CheckoutAttempt } from './entity';
export function reusableCheckout(attempt: CheckoutAttempt, now: number) {
    return Number.isFinite(attempt.createdAt) && now >= attempt.createdAt && now - attempt.createdAt < 23 * 60 * 60 * 1000;
}
export function canonicalCheckout(value: unknown): string {
    if (Array.isArray(value))
        return '[' + value.map(canonicalCheckout).join(',') + ']';
    if (value !== null && typeof value === 'object')
        return '{' + Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => JSON.stringify(k) + ':' + canonicalCheckout(v)).join(',') + '}';
    return JSON.stringify(value) ?? 'null';
}
export { checkoutError } from './errors';
export type { CheckoutError } from './errors';
export type { CheckoutDraftItem, CheckoutDraftSource } from './draft';
