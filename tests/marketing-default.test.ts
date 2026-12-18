import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultAdvertisingEnabled, marketingProviderEnabled} from '@/src/domain/marketing';
import {requestAdvertisingDefault} from '@/src/infrastructure/marketing';
import {requestCapiContext, requestCapiEligibility} from '@/src/infrastructure/meta-capi';
import {advertisingAllowed, advertisingBasis} from '@/src/interface/marketing/consent';
import {syncAdvertisingConsent} from '@/src/interface/marketing';

test('measurement frames remain disabled after their URL is rewritten to a public shopping path', () => {
  for (const path of ['/tracking/meta', '/shop', '/cart', '/privacy', '/wipers/WPFP1826']) {
    assert.equal(marketingProviderEnabled(true, false, path), false);
  }
  assert.equal(marketingProviderEnabled(true, true, '/shop'), true);
  assert.equal(marketingProviderEnabled(false, true, '/shop'), false);
  for (const path of ['/tracking/meta', '/admin', '/account', '/account/orders']) {
    assert.equal(marketingProviderEnabled(true, true, path), false);
  }
});

test('the default requires a production New Zealand request with verified proxy provenance', async () => {
  assert.equal(defaultAdvertisingEnabled('NZ', true, true), true);
  for (const country of [null, 'AU', 'GB', 'nz']) assert.equal(defaultAdvertisingEnabled(country, true, true), false);
  assert.equal(defaultAdvertisingEnabled('NZ', false, true), false);
  assert.equal(defaultAdvertisingEnabled('NZ', true, false), false);
  const secret = 'a'.repeat(64);
  const request = (country: string, proof = secret) => new Request('https://nexautoparts.co.nz', {
    headers: {'cf-ipcountry': country, 'x-nexauto-origin-proof': proof},
  });
  const config = {production: true, enforce: true, secret};
  assert.equal(await requestAdvertisingDefault(request('NZ'), config), true);
  assert.equal(await requestAdvertisingDefault(request('NZ', 'b'.repeat(64)), config), false);
  assert.equal(await requestAdvertisingDefault(request('GB'), config), false);
  assert.equal(await requestAdvertisingDefault(request('NZ'), {...config, production: false}), false);
  assert.equal(await requestAdvertisingDefault(request('NZ'), {...config, enforce: false}), false);
});

test('a default cookie is never sufficient without server verification and is audited separately from a choice', () => {
  const request = (cookie = 'default', privacy: Record<string, string> = {}) => new Request('https://nexautoparts.co.nz/checkout', {
    headers: {cookie: `nexauto-ad-consent=${cookie}`, 'user-agent': 'Synthetic browser', ...privacy},
  });
  assert.equal(requestCapiContext(request()), null);
  const context = requestCapiContext(request(), '192.0.2.1', true);
  assert.equal(context?.basis, 'nz_default');
  assert.equal(requestCapiContext(request('granted'))?.basis, 'explicit');
  assert.equal(requestCapiEligibility(request(), true, context, true), 'permitted');
  assert.equal(requestCapiEligibility(request(), true, context), 'missing');
  for (const privacy of [{dnt: '1'}, {'sec-gpc': '1'}]) assert.equal(requestCapiContext(request('default', privacy), '', true), null);
  assert.equal(requestCapiContext(request('denied'), '', true), null);
});

test('browser defaults preserve opt-outs and never write an explicit consent record', () => {
  const keys = ['document', 'location', 'navigator', 'localStorage'];
  const previous = keys.map(key => Object.getOwnPropertyDescriptor(globalThis, key));
  let choice: string | null = null;
  let cookie = 'nexauto-ad-consent=default';
  const writes: string[] = [];
  const browser = {document: {get cookie() {return cookie;}, set cookie(value: string) {writes.push(value); cookie = value.split(';')[0] ?? '';}},
    location: new URL('https://nexautoparts.co.nz'), navigator: {doNotTrack: '0'},
    localStorage: {getItem: () => choice}};
  for (const [key, value] of Object.entries(browser)) Object.defineProperty(globalThis, key, {configurable: true, value});
  try {
    assert.equal(advertisingBasis(), 'nz_default');
    syncAdvertisingConsent(true, 'nz_default');
    assert.match(writes[0] ?? '', /nexauto-ad-consent=default;/);
    choice = 'denied'; assert.equal(advertisingAllowed(), false);
    choice = 'granted'; assert.equal(advertisingBasis(), 'explicit');
    Object.defineProperty(navigator, 'doNotTrack', {value: '1', configurable: true});
    assert.equal(advertisingAllowed(), false);
  } finally {
    keys.forEach((key, index) => {const value = previous[index]; if (value) Object.defineProperty(globalThis, key, value); else Reflect.deleteProperty(globalThis, key);});
  }
});
