import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { NextResponse } from 'next/server';
import { matchFrontInstallationGuide, isGuideRefinement, type ConnectorGuideMapping } from '../src/domain/installation-guides';
import type { WiperEvidence } from '../src/domain/fitment';
import { makeReadInstallationGuide, makeReadVehicleInstallationGuide } from '../src/application/installation-guides';
import { makeInstallationGuideRepository } from '../src/infrastructure/installation-guides';
import { installationGuides, guideNumberFromHash, guideNumberFromTopic, readRefinedInstallationGuide, installationVideoSource } from '../src/interface/installation-guides';
import { createGuideMatchHandler } from '../src/interface/installation-guide-match';
import type { VehicleContext } from '../src/domain/vehicle';
import { readFileSync, existsSync } from 'node:fs';

const evidence = (id: string, code: string | null): WiperEvidence => ({ applicationId: id, configurationId: 'configuration',
  driverLengthIn: 24, passengerLengthIn: 16, rearLengthIn: 12, frontConnector: code, rearConnector: '08' });
const repo = makeInstallationGuideRepository();
let mappings: ConnectorGuideMapping[] = [];
before(async () => { mappings = await repo.mappings('wipers', 'front'); });
const match = (ids: string[], rows: WiperEvidence[], links = mappings) => matchFrontInstallationGuide(ids, rows, links);
const vehicle: VehicleContext = { makeId: 'mk_one', modelId: 'md_one', make: 'Example', model: 'Car', year: '2020', applicationId: 'ap_one' };

test('guide resolution requires complete candidate coverage and an unambiguous front connector', () => {
  assert.deepEqual(match([], []), { status: 'none' });
  assert.deepEqual(match(['a'], []), { status: 'missing' });
  assert.deepEqual(match(['a'], [evidence('a', null)]), { status: 'missing' });
  assert.deepEqual(match(['a'], [evidence('a', 'unknown')]), { status: 'missing' });
  assert.deepEqual(match(['a', 'b'], [evidence('a', '1')]), { status: 'partial' });
  assert.deepEqual(match(['a', 'b'], [evidence('a', '01'), evidence('b', null)]), { status: 'partial' });
  assert.deepEqual(match(['a', 'b'], [evidence('a', '01'), evidence('b', '2')]), { status: 'ambiguous' });
  assert.deepEqual(match(['a'], [evidence('a', '01'), evidence('a', '02')]), { status: 'ambiguous' });
  assert.deepEqual(match(['a', 'a', 'b'], [evidence('a', '1'), evidence('b', '01'), evidence('outside', '17')]),
    { status: 'matched', topicId: 'wipers/adapter-01' });
  assert.deepEqual(match(['a'], [evidence('a', '16b ')]), { status: 'matched', topicId: 'wipers/adapter-16' });
  assert.deepEqual(match(['a'], [evidence('a', '017')]), { status: 'matched', topicId: 'wipers/adapter-17' });
  const unrelated: ConnectorGuideMapping[] = [{ topic: { id: 'wrong', category: 'filters', position: 'front' }, codes: ['01'] },
    { topic: { id: 'rear-only', category: 'wipers', position: 'rear' }, codes: ['01'] }];
  assert.deepEqual(match(['a'], [evidence('a', '01')], unrelated), { status: 'missing' });
});

test('all confirmed front codes resolve to their own published topic without rear fallback', async () => {
  for (const [index, mapping] of mappings.entries()) {
    assert.equal(mapping.topic.id, `wipers/adapter-${String(index + 1).padStart(2, '0')}`);
    for (const code of mapping.codes) assert.deepEqual(match(['a'], [evidence('a', code)]), { status: 'matched', topicId: mapping.topic.id });
  }
  assert.equal(mappings.length, 17);
  assert.deepEqual(await repo.mappings('wipers', 'rear'), []);
  assert.deepEqual(await repo.mappings('filters', 'front'), []);
  const copy = await repo.mappings('wipers', 'front');
  copy[0]?.codes.push('forged');
  assert.equal((await repo.mappings('wipers', 'front'))[0]?.codes.includes('forged'), false);
});

test('tutorial refinement cannot leave the original selected vehicle or quick-version membership', () => {
  assert.equal(isGuideRefinement(null, vehicle), false);
  assert.equal(isGuideRefinement(vehicle, vehicle), true);
  const quick = { ...vehicle, applicationId: undefined, applicationIds: ['ap_one', 'ap_two'], variantGroup: 'same-version' };
  assert.equal(isGuideRefinement(quick, vehicle), true);
  assert.equal(isGuideRefinement(quick, { ...vehicle, applicationId: 'ap_three' }), false);
  for (const field of ['makeId', 'modelId', 'year']) assert.equal(isGuideRefinement(quick, { ...vehicle, [field]: 'other' }), false);
  assert.equal(isGuideRefinement(quick, quick), false);
  assert.equal(isGuideRefinement({ ...vehicle, applicationId: undefined }, vehicle), false);
});

test('application skips storage without a vehicle and fails safely on either repository failure', async () => {
  let calls = 0;
  const read = makeReadInstallationGuide(repo, { wipers: async ids => { calls++; return ids.map(id => evidence(id, '09')); } });
  assert.deepEqual(await read([]), { ok: true, value: { status: 'none' } });
  assert.equal(calls, 0);
  assert.deepEqual(await read(['a', 'b']), { ok: true, value: { status: 'matched', topicId: 'wipers/adapter-09' } });
  assert.equal(calls, 1);
  const fail = async (): Promise<never> => { throw new Error('storage failure'); };
  for (const reader of [makeReadInstallationGuide({ mappings: fail }, { wipers: async () => [] }), makeReadInstallationGuide(repo, { wipers: fail })]) {
    assert.deepEqual(await reader(['a']), { ok: false, error: { code: 'GUIDE_UNAVAILABLE' } });
  }
});

test('vehicle guide use case revalidates exact candidate membership and isolates tutorial drafts', async () => {
  let resolved: VehicleContext | null = null;
  const read = makeReadInstallationGuide(repo, { wipers: async ids => ids.map(id => evidence(id, '01')) });
  const useCase = makeReadVehicleInstallationGuide(read, async context => {
    resolved = context;
    return { ok: true, value: { applications: [{ id: 'ap_one' }] } };
  });
  assert.deepEqual(await useCase(null), { ok: true, value: { status: 'none' } });
  assert.equal(resolved, null);
  assert.equal((await useCase(vehicle)).ok, true);
  assert.deepEqual(resolved, vehicle);
  const quick = { ...vehicle, applicationId: undefined, applicationIds: ['ap_one', 'ap_two'], variantGroup: 'version' };
  assert.equal((await useCase(quick, vehicle)).ok, true);
  assert.deepEqual(resolved, vehicle);
  assert.deepEqual(quick.applicationIds, ['ap_one', 'ap_two']);
  assert.deepEqual(await useCase(quick, { ...vehicle, applicationId: 'outside' }), { ok: false, error: { code: 'INVALID_GUIDE_SELECTION' } });
  for (const resolver of [async () => ({ ok: true, value: null }), async () => ({ ok: false, error: 'offline' })]) {
    assert.deepEqual(await makeReadVehicleInstallationGuide(read, resolver)(vehicle), { ok: false, error: { code: 'GUIDE_UNAVAILABLE' } });
  }
  const offline = makeReadVehicleInstallationGuide(read, async () => { throw new Error('network'); });
  assert.deepEqual(await offline(vehicle), { ok: false, error: { code: 'GUIDE_UNAVAILABLE' } });
});

test('all 18 supplied photos belong to their own guides', () => {
  assert.equal(installationGuides.length, 18);
  for (const guide of installationGuides) {
    assert.equal(guide.image, `/installation-guides/adapter-${guide.number}.png`);
    assert.ok(existsSync(`public${guide.image}`));
  }
  const source = readFileSync('app/wipers/[sku]/page.tsx', 'utf8');
  assert.equal((source.match(/href="\/wiper-installation-guides"/g) ?? []).length, 2);
  assert.equal(source.includes('Installation FAQs'), false);
  assert.equal(guideNumberFromHash('#adapter-09', installationGuides), '09');
  for (const hash of ['', '#adapter-99', '#adapter-9', '#refine-vehicle', '#adapter-01?fit=1']) assert.equal(guideNumberFromHash(hash, installationGuides), null);
  assert.equal(guideNumberFromTopic({ status: 'matched', topicId: 'wipers/adapter-16' }), '16');
  assert.equal(guideNumberFromTopic({ status: 'matched', topicId: 'filters/adapter-16' }), null);
  assert.equal(guideNumberFromTopic({ status: 'partial' }), null);
});

test('arm diagrams belong to their own guides, including the user-confirmed 19 mm diagram for 18', () => {
  for (const guide of installationGuides) {
    assert.equal(guide.armImage, `/installation-guides/arm-${guide.number}.png`);
    assert.ok(existsSync(`public${guide.armImage}`));
  }
});

test('video sources allow only valid YouTube IDs and discard untrusted playback or redirect parameters', () => {
  for (const guide of installationGuides) {
    const source = installationVideoSource(guide.videoUrl);
    assert.ok(source);
    assert.equal(new URL(source.embedUrl).hostname, 'www.youtube-nocookie.com');
    assert.equal(new URL(source.embedUrl).searchParams.get('playsinline'), '1');
    assert.equal(new URL(source.watchUrl).searchParams.get('v'), new URL(guide.videoUrl).pathname.slice(1));
  }
  const expected = installationVideoSource('https://youtu.be/2s7r8tH3AHU');
  assert.deepEqual(installationVideoSource('https://www.youtube.com/watch?v=2s7r8tH3AHU&origin=https://evil.example&autoplay=0'), expected);
  for (const value of ['javascript:alert(1)', 'http://youtu.be/2s7r8tH3AHU', 'https://youtu.be.evil.example/2s7r8tH3AHU',
    'https://www.youtube.com.evil.example/watch?v=2s7r8tH3AHU', 'https://evil.example/watch?v=2s7r8tH3AHU',
    'https://user:password@youtu.be/2s7r8tH3AHU', 'https://youtu.be:444/2s7r8tH3AHU',
    'https://youtu.be/short', 'https://youtu.be/2s7r8tH3AHU/extra', 'https://youtube.com/watch?v=bad', 'not a URL']) {
    assert.equal(installationVideoSource(value), null);
  }
});

const guard = async () => ({ response: null, headers: new Headers({ 'Cache-Control': 'private, no-store' }) });
const request = (body: unknown = vehicle, path = '/api/installation-guides/match', contentType = 'application/json') =>
  new Request(`https://nexautoparts.co.nz${path}`, { method: 'POST', headers: { 'Content-Type': contentType }, body: JSON.stringify(body) });

test('guide API validates bounded JSON and preserves guard limits and unified response envelopes', async () => {
  let reads = 0;
  const handler = createGuideMatchHandler({ guard, read: async () => { reads++; return { ok: true, value: { status: 'matched', topicId: 'wipers/adapter-09' } }; } });
  const response = await handler(request());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, data: { status: 'matched', topicId: 'wipers/adapter-09' } });
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  for (const invalid of [request({}), request(vehicle, '/api/installation-guides/match?ids=all'), request(vehicle, undefined, 'text/plain'), request('x'.repeat(5000)),
    new Request('https://nexautoparts.co.nz/api/installation-guides/match', { method: 'POST', headers: { 'Content-Type': 'application/json' } }),
    new Request('https://nexautoparts.co.nz/api/installation-guides/match'),
    new Request('https://nexautoparts.co.nz/api/installation-guides/match', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{broken' })]) {
    const result = await handler(invalid); assert.ok([400, 415].includes(result.status)); assert.equal((await result.json()).ok, false);
  }
  assert.equal(reads, 1);
  const limited = createGuideMatchHandler({ guard: async () => ({ response: NextResponse.json({}, { status: 429 }), headers: new Headers({ 'Retry-After': '20' }) }), read: async () => { throw new Error('must not read'); } });
  const denied = await limited(request());
  assert.equal(denied.status, 429); assert.equal(denied.headers.get('Retry-After'), '20');
  assert.equal((await denied.json()).error.code, 'RATE_LIMITED');
  for (const code of ['INVALID_GUIDE_SELECTION', 'GUIDE_UNAVAILABLE']) {
    const deniedHandler = createGuideMatchHandler({ guard, read: async () => code === 'INVALID_GUIDE_SELECTION' ? { ok: false, error: { code: 'INVALID_GUIDE_SELECTION' } } : { ok: false, error: { code: 'GUIDE_UNAVAILABLE' } } });
    assert.equal((await deniedHandler(request())).status, code === 'INVALID_GUIDE_SELECTION' ? 409 : 503);
  }
  const offline = createGuideMatchHandler({ guard, read: async () => { throw new Error('network'); } });
  assert.equal((await offline(request())).status, 503);
});

test('refinement client sends an isolated draft and rejects malformed API data', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (_url, options) => {
      assert.equal(options?.method, 'POST'); assert.equal(options.body, JSON.stringify(vehicle));
      return Response.json({ ok: true, data: { status: 'matched', topicId: 'wipers/adapter-09' } });
    };
    assert.deepEqual(await readRefinedInstallationGuide(vehicle, new AbortController().signal), { status: 'matched', topicId: 'wipers/adapter-09' });
    globalThis.fetch = async () => Response.json({}, { status: 503 });
    await assert.rejects(readRefinedInstallationGuide(vehicle, new AbortController().signal));
    globalThis.fetch = async () => Response.json({ ok: true, data: { status: 'matched', topicId: 'unsafe' } });
    await assert.rejects(readRefinedInstallationGuide(vehicle, new AbortController().signal));
  } finally { globalThis.fetch = original; }
});
