import test from 'node:test';
import assert from 'node:assert/strict';
import console from 'node:console';
import { setImmediate } from 'node:timers';
import { waitFor } from '../src/features/heartlock/util.js';

const flush = () => new Promise(resolve => setImmediate(resolve));

async function settle(t, promise, totalMs, step = 100) {
    let result;
    promise.then(value => { result = value; });
    for (let elapsed = 0; elapsed < totalMs && result === undefined; elapsed += step) {
        await flush();
        t.mock.timers.tick(step);
    }
    await flush();
    return result;
}

test('waitFor resolves true as soon as the predicate holds', async t => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    let ready = false;
    const promise = waitFor(() => ready, 1000);
    globalThis.setTimeout(() => { ready = true; }, 250);
    assert.equal(await settle(t, promise, 1000), true);
});

test('waitFor gives up with false at the given timeout', async t => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    assert.equal(await settle(t, waitFor(() => false, 500), 2000), false);
});

test('waitFor never waits forever: timeout 0 / omitted falls back to a bounded default', async t => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    assert.equal(await settle(t, waitFor(() => false, 0), 60000), false);
    assert.equal(await settle(t, waitFor(() => false), 60000), false);
});

test('waitFor treats a throwing predicate as not ready instead of rejecting', async t => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    t.mock.method(console, 'warn', () => {});
    assert.equal(await settle(t, waitFor(() => { throw new Error('boom'); }, 300), 1000), false);
});
