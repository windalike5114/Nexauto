import { beforeEach } from 'node:test';

// These fixtures describe normal trading; campaign tests set their own dates.
export function mockRegularTradingDate() {
  beforeEach(context => {
    context.mock.method(Date, 'now', () => Date.parse('2026-10-01T12:00:00Z'));
  });
}
