import test from 'node:test';
import assert from 'node:assert/strict';
import {makeOptionalConversion} from '@/src/application/meta-capi';
import {makeCapiBrowserPost, makeCapiFlushGet} from '@/src/interface/meta-capi';
import {requestCapiContext} from '@/src/infrastructure/meta-capi';

test('optional conversion failure is contained without changing the confirmed payment result', async () => {
  const payment = {status: 'paid', inventory: 'committed', emailId: 'already-sent'};
  for (const record of [async () => false, async () => {throw new Error('Synthetic outage');}]) {
    const before = structuredClone(payment);
    const result = await makeOptionalConversion(record)(payment);
    assert.deepEqual(result, {ok: false, error: 'CAPI_UNAVAILABLE'});
    assert.deepEqual(payment, before);
  }
  assert.deepEqual(await makeOptionalConversion(async () => true)(payment), {ok: true, value: true});
});

test('matching uses the explicitly verified visitor address and keeps consent mandatory', () => {
  const request = new Request('https://nexautoparts.co.nz/checkout', {headers: {
    cookie: 'nexauto-ad-consent=granted; _fbc=fb.1.1795080000000.synthetic',
    'user-agent': 'Synthetic browser', 'x-forwarded-for': '192.0.2.20', 'cf-connecting-ip': '192.0.2.99',
  }});
  assert.equal(requestCapiContext(request, '198.51.100.10')?.user.client_ip_address, '198.51.100.10');
  assert.equal(requestCapiContext(request, '')?.user.client_ip_address, undefined);
  const declined = new Request(request, {headers: {'user-agent': 'Synthetic', cookie: 'nexauto-ad-consent=denied'}});
  assert.equal(requestCapiContext(declined, '198.51.100.10'), null);
});

test('browser matching failures return a measurement error without throwing', async () => {
  const post = makeCapiBrowserPost({enabled: () => true, context: async () => {throw new Error('Synthetic');},
    allow: async () => true, now: Date.now, record: async () => ({ok: true, value: true})});
  const response = await post(new Request('https://nexautoparts.co.nz/api/marketing/events', {
    method: 'POST', headers: {origin: 'https://nexautoparts.co.nz'}, body: '{}',
  }));
  assert.equal(response.status, 503);
});

test('the retry endpoint authenticates before touching conversion storage', async () => {
  let calls = 0;
  let enabled = true;
  let fail = false;
  const get = makeCapiFlushGet({authorize: header => header === 'Bearer synthetic' ? 200 : 401,
    enabled: () => enabled, flush: async () => {calls++; if (fail) throw new Error('Synthetic');
      return {ok: true, value: {attempted: 2, sent: 1}};}});
  const request = (authorized = true) => new Request('https://nexautoparts.co.nz/api/internal/meta-capi', {
    headers: authorized ? {authorization: 'Bearer synthetic'} : {},
  });
  assert.equal((await get(request(false))).status, 401);
  assert.equal(calls, 0);
  assert.deepEqual(await (await get(request())).json(), {attempted: 2, sent: 1});
  enabled = false;
  assert.deepEqual(await (await get(request())).json(), {enabled: false});
  assert.equal(calls, 1);
  enabled = true; fail = true;
  assert.equal((await get(request())).status, 503);
});
