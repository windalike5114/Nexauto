

export class AdminOrderDetailInvalidIdError extends Error {
  readonly code='ADMIN_ORDER_INVALID_ID';
  constructor() {
    super("Admin order detail requires a valid order ID.");
    this.name = "AdminOrderDetailInvalidIdError";
  }
}

export class AdminOrderDetailNotFoundError extends Error {
  readonly code='ADMIN_ORDER_NOT_FOUND';
  constructor() {
    super("Order was not found.");
    this.name = "AdminOrderDetailNotFoundError";
  }
}

export class AdminOrderDetailCriticalError extends Error {
  readonly code='ADMIN_ORDER_UNAVAILABLE';
  constructor(message = "Order detail could not be loaded.") {
    super(message);
    this.name = "AdminOrderDetailCriticalError";
  }
}

export class AdminCustomerDetailInvalidIdError extends Error {
  readonly code='ADMIN_CUSTOMER_INVALID_ID';
  constructor() {
    super("Admin customer detail requires a valid customer profile ID.");
    this.name = "AdminCustomerDetailInvalidIdError";
  }
}

export class AdminCustomerDetailNotFoundError extends Error {
  readonly code='ADMIN_CUSTOMER_NOT_FOUND';
  constructor() {
    super("Customer profile was not found.");
    this.name = "AdminCustomerDetailNotFoundError";
  }
}
export class AdminQueryUnavailableError extends Error {
  readonly code='ADMIN_QUERY_UNAVAILABLE';
  constructor(){super('Admin data could not be loaded.');}
}
