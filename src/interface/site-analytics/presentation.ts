const labels: Record<string, string> = {
  page_view: 'Page viewed', vehicle_selected: 'Vehicle selected', add_to_cart: 'Added to cart',
  remove_from_cart: 'Removed from cart',
  checkout_started: 'Opened checkout', address_invalid: 'Contact or address validation failed',
  coupon_applied: 'Coupon applied', coupon_failed: 'Coupon could not be applied',
  checkout_connection_error: 'Browser could not confirm checkout',
  checkout_returned: 'Returned from payment', exit_feedback: 'Exit feedback',
  checkout_submitted: 'Submitted checkout', checkout_error: 'Checkout could not proceed',
  payment_session_created: 'Stripe session created', payment_failed: 'Payment attempt failed',
  payment_expired: 'Payment session expired', payment_processing: 'Payment processing',
  payment_succeeded: 'Stripe confirmed payment', payment_sync_error: 'Payment confirmation sync error',
  paid: 'Paid', refunded: 'Refunded', paid_awaiting_sync: 'Paid in Stripe · order not finalised',
  processing: 'Payment processing', cancelled: 'Cancelled', failed: 'Payment attempt failed',
  open: 'Awaiting payment', expired: 'Expired without payment', session_missing: 'No payment session recorded',
  CHECKOUT_UNAVAILABLE: 'Checkout service unavailable', CHECKOUT_CONFLICT: 'Checkout details changed',
  CHECKOUT_RECOVERY_REQUIRED: 'Checkout requires recovery', CHECKOUT_SESSION_REQUIRED: 'Essential checkout cookie unavailable',
  INVENTORY_UNAVAILABLE: 'Item unavailable', INVENTORY_NOT_CONFIGURED: 'Inventory not configured',
  WELCOME_COUPON_UNAVAILABLE: 'Welcome coupon unavailable', COUPON_INVALID: 'Coupon rejected',
  PRODUCT_UNAVAILABLE: 'Product unavailable', PAYMENT_SESSION_CREATION_FAILED: 'Could not create payment session',
  insufficient_funds: 'Insufficient funds', authentication_failed: 'Payment authentication failed',
  card_declined: 'Card declined', expired_card: 'Card expired', processing_error: 'Payment provider processing error',
  provider_failure: 'Payment provider reported a failure', webhook_processing_failed: 'Payment webhook could not update the order',
  fitment: 'Unsure about fit', price: 'Price', delivery: 'Delivery', payment: 'Payment difficulty',
  later: 'Will order later', other: 'Other',
};
export function analyticsLabel(value: string) {
  return labels[value] ?? 'Unknown';
}
export function activeDuration(seconds: number) {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}m ${whole % 60}s`;
}
