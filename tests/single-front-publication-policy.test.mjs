import test from 'node:test';
import assert from 'node:assert/strict';
import { verifiedFrontShape, retainedSingleRear } from '../scripts/catalog/single-front-publication-policy.mjs';

test('single publication requires explicit source evidence and never infers count from missing passenger', () => {
  assert.throws(() => verifiedFrontShape({ count: 1, driver: 24, passenger: null }));
  assert.throws(() => verifiedFrontShape({ count: 1, driver: 24, passenger: null, records: [{ raw_skus: ['WUA-24_D'] }] }));
  assert.throws(() => verifiedFrontShape({ count: 1, driver: 24, passenger: 18, ownerConfirmed: true }));
  assert.deepEqual(verifiedFrontShape({ count: 1, driver: 24, passenger: null, records: [{ raw_skus: ['WUA-24_C'] }] }),
    { count: 1, driver: 24, passenger: null });
  assert.deepEqual(verifiedFrontShape({ count: 1, driver: 28, passenger: null, ownerConfirmed: true }),
    { count: 1, driver: 28, passenger: null });
  assert.throws(() => verifiedFrontShape({ count: 2, driver: 24, passenger: null }));
  assert.equal(verifiedFrontShape({ count: 2, driver: 26, passenger: 28 }).count, 2);
});

test('wagon rear data cannot leak into single-front sedan or convertible publication', () => {
  assert.equal(retainedSingleRear('Sedan', 18), null);
  assert.equal(retainedSingleRear('Convertible', 18), null);
  assert.equal(retainedSingleRear('Wagon', 16), 16);
  assert.equal(retainedSingleRear('Hatchback', 12), 12);
});
