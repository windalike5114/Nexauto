import test from 'node:test';
import assert from 'node:assert/strict';
import {replaceMarketingFrameUrl} from '@/src/interface/marketing';

test('Pixel URLs preserve router state and do not invoke Next navigation or recreate storefront providers', () => {
    const keys = ['History', 'history'];
    const previous = keys.map(key => Object.getOwnPropertyDescriptor(globalThis, key));
    const calls: {state: unknown; url: string | URL | null | undefined}[] = [];
    class NativeHistory {
        replaceState(state: unknown, _unused: string, url?: string | URL | null) {calls.push({state, url});}
    }
    const state = {route: '/tracking/meta'};
    const current = {state, replaceState() {throw new Error('Next router must not navigate');}};
    Object.defineProperty(globalThis, 'History', {configurable: true, value: NativeHistory});
    Object.defineProperty(globalThis, 'history', {configurable: true, value: current});
    try {
        replaceMarketingFrameUrl('/shop');
        replaceMarketingFrameUrl(new URL('https://nexautoparts.co.nz/tracking/meta?fbclid=synthetic'));
        assert.equal(calls.length, 2);
        assert.equal(calls[0]?.state, state);
        assert.equal(calls[0]?.url, '/shop');
        assert.equal(current.state.route, '/tracking/meta');
    } finally {
        keys.forEach((key, index) => {const value = previous[index]; if (value) Object.defineProperty(globalThis, key, value); else Reflect.deleteProperty(globalThis, key);});
    }
});
