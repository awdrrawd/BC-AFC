import test from 'node:test';
import assert from 'node:assert/strict';
import console from 'node:console';
import { reportError } from '../src/util/report.js';

test('reportError keeps the original error object and throttles only identical repeats', t => {
    let now = 1000;
    t.mock.method(Date, 'now', () => now);
    const warn = t.mock.method(console, 'warn', () => {});
    const first = new TypeError('boom');
    reportError('scope', first);
    reportError('scope', new TypeError('boom'));
    assert.equal(warn.mock.callCount(), 1);
    assert.equal(warn.mock.calls[0].arguments[1], first);
    reportError('scope', new TypeError('different'));
    assert.equal(warn.mock.callCount(), 2);
    now += 60000;
    reportError('scope', first);
    assert.equal(warn.mock.callCount(), 3);
    assert.match(warn.mock.calls[2].arguments[0], /另有 1 次/);
});

test('reportError never throws, even for hostile values', t => {
    t.mock.method(console, 'warn', () => { throw new Error('console broken'); });
    assert.doesNotThrow(() => reportError('hostile', Object.create(null)));
    assert.doesNotThrow(() => reportError('null', null));
    assert.doesNotThrow(() => reportError('console', new Error('x')));
});
