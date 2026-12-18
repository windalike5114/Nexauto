import test from 'node:test';
import assert from 'node:assert/strict';
import { connectMarketingFrame } from '../components/marketing/transport';
import { marketingEventName } from '../src/interface/marketing';

test('frame handshake rejects foreign senders, removes private URL data and drains consented events once', () => {
    const keys = ['window', 'location', 'localStorage'];
    const saved = keys.map(key => Object.getOwnPropertyDescriptor(globalThis, key));
    const browser = new EventTarget();
    const messages: { data: unknown; origin: string }[] = [];
    const storage = new Map<string, string>();
    const frameWindow = { postMessage(data: unknown, origin: string) { messages.push({ data, origin }); } };
    const origin = 'https://nexautoparts.co.nz';
    Object.defineProperty(globalThis, 'window', { configurable: true, value: browser });
    Object.defineProperty(globalThis, 'location', { configurable: true, value: new URL(origin+'/checkout/success?session_id=cs_live_private&email=private@example.com&fbclid=click_123') });
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value), removeItem: (key: string) => storage.delete(key),
    } });
    function receive(data: unknown, source: object = frameWindow, sender = origin) {
        const event = new Event('message');
        Object.defineProperties(event, { data: { value: data }, source: { value: source }, origin: { value: sender } });
        browser.dispatchEvent(event);
    }
    function emit(detail: unknown) { browser.dispatchEvent(new CustomEvent(marketingEventName, { detail })); }
    const stop = connectMarketingFrame({ current: { contentWindow: frameWindow } });
    try {
        emit({ name: 'PageView', page_path: '/shop' });
        receive({ type: 'meta-ready' }, {}, origin);
        receive({ type: 'meta-ready' }, frameWindow, 'https://evil.example');
        receive({ type: 'unknown' });
        assert.equal(messages.length, 0);
        receive({ type: 'meta-frame-mounted' });
        assert.deepEqual(messages[0], { data: { type: 'meta-init', fbclid: 'click_123' }, origin });
        assert.equal(JSON.stringify(messages).includes('private'), false);
        receive({ type: 'meta-ready' });
        assert.equal(messages.length, 2);
        const purchase = { name: 'Purchase', value: 59.99, currency: 'NZD', event_id: 'purchase_'+'a'.repeat(64) };
        emit(purchase);
        emit(purchase);
        emit({ name: 'PageView', email: 'private@example.com' });
        emit({ name: 'PageView', page_path: '/account' });
        assert.equal(messages.length, 3);
        stop();
        emit({ name: 'PageView' });
        assert.equal(messages.length, 3);
    } finally {
        stop();
        keys.forEach((key, index) => {
            const descriptor = saved[index];
            if (descriptor) Object.defineProperty(globalThis, key, descriptor);
            else Reflect.deleteProperty(globalThis, key);
        });
    }
});
