import test from 'node:test';
import assert from 'node:assert/strict';
import type {MarketingEvent} from '@/src/domain/marketing';
import {makeCapiBrowserDispatcher} from '@/src/interface/marketing';

const event: MarketingEvent = {name: 'PageView', page_path: '/specials', event_id: 'action_11111111-1111-4111-8111-111111111111'};
function fixture() {
    let now = 0;
    let cookie = '';
    let allowed = true;
    let hide = () => {};
    const timers: (() => void)[] = [];
    const sent: {event: MarketingEvent; path: string}[] = [];
    const dispatch = makeCapiBrowserDispatcher({
        allowed: () => allowed, cookie: () => cookie, now: () => now,
        delay: callback => {timers.push(callback);}, onPageHide: callback => {hide = callback;},
        send: (value, path) => {sent.push({event: value, path});},
    });
    return {dispatch, sent, timers,
        ready() {cookie = '_fbp=fb.1.1795080000000.123';},
        deny() {allowed = false;}, hide() {hide();},
        tick(milliseconds: number) {now += milliseconds; timers.shift()?.();},
    };
}

test('first CAPI view waits for the Pixel cookie and preserves its identifier and original path', () => {
    const state = fixture();
    state.dispatch(event, '/specials');
    assert.equal(state.sent.length, 0);
    state.ready(); state.tick(50);
    assert.deepEqual(state.sent, [{event, path: '/specials'}]);
});

test('returning browser events with an existing Pixel cookie are sent immediately', () => {
    const state = fixture(); state.ready();
    state.dispatch(event, '/specials');
    assert.equal(state.sent.length, 1);
    assert.equal(state.timers.length, 0);
});

test('blocked or slow Pixel scripts cannot hold a CAPI event beyond two seconds', () => {
    const state = fixture();
    state.dispatch(event, '/specials'); state.tick(1950);
    assert.equal(state.sent.length, 0);
    state.tick(50);
    assert.deepEqual(state.sent, [{event, path: '/specials'}]);
});

test('pagehide flushes pending CAPI events before the cookie wait expires', () => {
    const state = fixture();
    state.dispatch(event, '/specials'); state.hide();
    assert.equal(state.sent.length, 1);
    state.ready(); state.tick(50);
    assert.equal(state.sent.length, 1);
});

test('revoking advertising permission discards a pending event before timer or pagehide delivery', () => {
    const state = fixture();
    state.dispatch(event, '/specials'); state.deny(); state.ready(); state.tick(50); state.hide();
    assert.equal(state.sent.length, 0);
    state.dispatch(event, '/specials');
    assert.equal(state.sent.length, 0);
});

test('repeated pending event IDs are queued once and events without an ID are ignored', () => {
    const state = fixture();
    state.dispatch(event, '/specials'); state.dispatch(event, '/shop');
    state.dispatch({name: 'PageView', page_path: '/specials'}, '/specials');
    assert.equal(state.timers.length, 1);
    state.hide();
    assert.deepEqual(state.sent, [{event, path: '/specials'}]);
});
