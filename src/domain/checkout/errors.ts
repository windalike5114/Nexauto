export type CheckoutError = {
    code: 'CHECKOUT_CONFLICT' | 'CHECKOUT_RECOVERY_REQUIRED' | 'INVENTORY_UNAVAILABLE' | 'INVENTORY_NOT_CONFIGURED' | 'WELCOME_COUPON_UNAVAILABLE' | 'CHECKOUT_UNAVAILABLE';
};
export function checkoutError(error: unknown): CheckoutError {
    const code = error instanceof Error ? error.message : '';
    switch (code) {
        case 'CHECKOUT_CONFLICT':
        case 'CHECKOUT_RECOVERY_REQUIRED':
        case 'INVENTORY_UNAVAILABLE':
        case 'INVENTORY_NOT_CONFIGURED':
        case 'WELCOME_COUPON_UNAVAILABLE':
            return { code };
        default:
            return { code: 'CHECKOUT_UNAVAILABLE' };
    }
}
