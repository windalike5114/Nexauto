import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { createFitmentRequestGuard } from '../src/infrastructure/di/quota';
import { usesCloudflareFitmentProtection } from '../src/interface/fitment-mode';
import { makeVehicleSecurityGuard } from '../src/interface/vehicle-security';
import { makeVehicleLookupClient } from '../src/interface/vehicle-client';

test('Cloudflare mode serves shopping reads without app quota, Redis or proof', async t => {
  const previous = process.env.NEXT_PUBLIC_FITMENT_PROTECTION;
  process.env.NEXT_PUBLIC_FITMENT_PROTECTION = 'cloudflare';
  t.after(() => {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_FITMENT_PROTECTION;
    else process.env.NEXT_PUBLIC_FITMENT_PROTECTION = previous;
  });
  const unexpected = async () => { throw new Error('Unexpected application bot check'); };
  const shared = createFitmentRequestGuard({
    store: { consume: unexpected }, network: unexpected, secret: () => 'test-secret',
    production: () => true, edgeOnly: usesCloudflareFitmentProtection,
  });
  const url = 'https://nexautoparts.co.nz/api/vehicles/applications';
  const vehicle = makeVehicleSecurityGuard({
    identity: unexpected, protect: unexpected, shared, edgeOnly: usesCloudflareFitmentProtection,
  });
  assert.equal((await shared(new Request(url), { requestClass: 'page' })).response, null);
  assert.equal((await vehicle('applications')(new Request(url))).response, null);
  assert.equal((await vehicle('applications')(new Request(url, {
    headers: { 'sec-fetch-site': 'cross-site' },
  }))).response?.status, 403);
  assert.equal((await shared(new Request('https://unknown.example/api/catalogue/page'))).response?.status, 403);
  const client = makeVehicleLookupClient(async (_url, init) => {
    assert.equal(new Headers(init?.headers).has('x-turnstile-token'), false);
    return Response.json({ ok: true, data: ['found'] });
  }, Date.now, unexpected);
  assert.deepEqual(await client.load('/api/vehicles/applications', z.array(z.string())), ['found']);
});
