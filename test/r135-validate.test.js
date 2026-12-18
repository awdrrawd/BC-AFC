import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { URL } from 'node:url';
import { HEARTLOCK_NAME, HSLOCK_NAME } from '../src/features/heartlock/config.js';
import { HEARTLOCK_PROPERTY_KEYS } from '../src/compat/heartlock-markers.js';

// R135 ItemPropertiesValidate hands properties without a PropertyData entry through unchanged, so AFC's
// Heart Lock markers (Name / HeartLockId / ExclusiveUnlock) survive every Item.Property overwrite without
// a dedicated hook. This runs the native function text against a PropertyData stub that registers only
// what BC registers for padlocks. If BC starts rejecting unknown keys (see the TODO in the source), these fail.

const entry = () => ({ validate: value => ({ status: 'ok', value }) });

function runtime() {
    const context = vm.createContext({
        CommonIsObject: value => value != null && typeof value === 'object' && !Array.isArray(value),
        CommonEntries: Object.entries,
        CommonAssign: Object.assign,
        CommonMax: Math.max,
        CommonObjectFlip: object => Object.fromEntries(Object.entries(object).map(([k, v]) => [v, k])),
        ItemPropertiesValidationStatus: { ok: 0, error: 1, criticalError: 2 },
        AssetLocks: { HighSecurityPadlock: {} },
        AssetGet: (family, group, name) => ({ Name: name, Group: { Name: group }, MaxTimer: 0 }),
        AppearanceItem: { fromAsset: (asset, options) => ({ Asset: asset, Property: options.property }) },
        ItemPropertiesGetBundleProperties: () => ({ extendedOptions: [] }),
        PropertyData: Object.fromEntries(['LockedBy', 'LockPickSeed', 'LockMemberNumber', 'LockMemberName', 'MemberNumberListKeys']
            .map(key => [key, entry()])),
    });
    vm.runInContext(fs.readFileSync(new URL('./fixtures/r135-validate.txt', import.meta.url), 'utf8'), context);
    return context;
}

const asset = { Name: 'Cuffs', Group: { Name: 'ItemArms' } };
const heartLock = () => ({ LockedBy: HSLOCK_NAME, LockMemberNumber: 2, Name: HEARTLOCK_NAME, HeartLockId: 'lock-1',
    LockPickSeed: '8,3,5', ExclusiveUnlock: true, MemberNumberListKeys: '2' });

test('R135 native validation keeps the unregistered Heart Lock markers', () => {
    const { value, status } = runtime().ItemPropertiesValidate(heartLock(), asset, {});
    assert.equal(status, 'ok');
    for (const key of HEARTLOCK_PROPERTY_KEYS) assert.deepEqual(value[key], heartLock()[key], key);
});

test('markers survive repeated init / sanitize overwrites of Item.Property', () => {
    const context = runtime();
    const item = { Asset: asset, Property: heartLock() };
    for (let pass = 0; pass < 3; pass++) item.Property = context.ItemPropertiesValidate(item.Property, item.Asset, {}).value;
    for (const key of HEARTLOCK_PROPERTY_KEYS) assert.notEqual(item.Property[key], undefined, key);
});

test('omit is still honoured', () => {
    const { value } = runtime().ItemPropertiesValidate(heartLock(), asset, { omit: ['HeartLockId', 'ExclusiveUnlock'] });
    assert.equal(value.HeartLockId, undefined);
    assert.equal(value.ExclusiveUnlock, undefined);
    assert.equal(value.Name, HEARTLOCK_NAME);
});

test('lockAsset is resolved for a known lock and handed to PropertyData validators', () => {
    const context = runtime();
    let seen;
    context.PropertyData.LockMemberNumber = { validate: (value, bundle) => { seen = bundle; return { status: 'ok', value }; } };
    context.ItemPropertiesValidate(heartLock(), asset, {});
    assert.equal(seen.lockAsset?.Name, HSLOCK_NAME);
    context.ItemPropertiesValidate({ LockedBy: 'NoSuchLock', LockMemberNumber: 2 }, asset, {});
    assert.equal(seen.lockAsset, undefined);
});
