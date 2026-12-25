import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import console from 'node:console';
import { URL } from 'node:url';

// BC R135 (#7048): equipped items are Proxies that throw on nullish Asset/Color/Difficulty/Property
// assignment and on delete. Runs the native handler (fixtures/r135-item-proxy.txt) around AFC's unlock paths.

const handlerContext = vm.createContext({ CommonHas: (set, key) => set.has(key), Reflect });
vm.runInContext(fs.readFileSync(new URL('./fixtures/r135-item-proxy.txt', import.meta.url), 'utf8'), handlerContext);
const proxyHandler = vm.runInContext('AppearanceItemProxyHandler', handlerContext);
const nativeItem = raw => new Proxy(raw, proxyHandler);

function runtime() {
    const sent = [];
    const c = vm.createContext({
        reportError(scope, error) { c.errors.push([scope, error]); }, errors: [],
        getLockDraft() {}, repairHeartLockDuplicates() {},
        Date, GRAB_WINDOW_MS: 14000, GRAB_COOLDOWN_MS: 120000, MAX_TEXT: 500,
        HEARTLOCK_NAME: 'HeartLock', HSLOCK_NAME: 'HighSecurityPadlock', HEART_LOCK_PICK_SEED: '8,3,5,10,4,2,6,7,1,9,0,11', EXT_KEY: 'AFC_HeartLock',
        DEFAULT_STORAGE: { padlocks: {} }, clone: value => JSON.parse(JSON.stringify(value)),
        state: { operations: {}, panel: {} }, _pendingRestore: new Set(), _restoreFailures: new Map(), MAX_RESTORE_ATTEMPTS: 3,
        isRestoreSuspended: () => false, th: key => key, chatLocalNotice() {},
        r132CompleteCraft: value => value, restoreSnapshotCraft: () => false,
        restoreHeartLockMarkers() {}, onHeartLockEvent() {}, emitHeartLockEvent() {},
        ServerAccountUpdate: { QueueData() {} }, ServerPlayerExtensionSettingsSync() {},
        CharacterRefresh() {}, ChatRoomCharacterUpdate() {}, rebaselineCurseIfNeeded() {},
        sendLocalizedAction() {}, log() {}, console, isMemberAllowedByMe: n => n === 2,
        // Native ValidationDeleteLock: drops lock keys and the Lock effect, leaving Effect: [].
        ValidationDeleteLock(property) {
            for (const key of ['LockedBy', 'LockMemberNumber', 'LockMemberName', 'LockMessage', 'MemberNumberListKeys']) delete property[key];
            if (Array.isArray(property.Effect)) property.Effect = property.Effect.filter(e => e !== 'Lock');
        },
        ValidationSanitizeProperties() {}, ValidationSanitizeLock() {},
        installHeartLockRemovalHook() {}, installHeartLockPropertyHooks() {}, setupOrgasmHooks() {},
        setTimeout() {}, HL_PANEL_ID: 'panel',
        InventoryGet: (ch, gn) => ch.Appearance.find(i => i.Asset.Group.Name === gn),
        AssetGet: () => ({}), InventoryRemove() {},
    });
    c.Player = { MemberNumber: 1, Name: 'Wearer', IsPlayer: () => true, Appearance: [], ExtensionSettings: {}, OnlineSharedSettings: {} };
    c.window = c; c.ChatRoomCharacter = [c.Player];
    c.ServerSend = (...args) => sent.push(args);
    for (const file of ['outfit-api', 'protection', 'validate', 'storage', 'snapshot', 'lock', 'net', 'timer', 'vibe']) {
        vm.runInContext(fs.readFileSync(new URL(file === 'net' ? '../src/net/heartlock.js' : `../src/features/heartlock/${file}.js`, import.meta.url), 'utf8')
            .replace(/^import [\s\S]*?;\r?\n/gm, '').replace(/export /g, ''), c);
    }
    vm.runInContext(fs.readFileSync(new URL('./fixtures/r132-extension-settings.txt', import.meta.url), 'utf8'), c);
    c.ensureStorage();
    const item = nativeItem({ Asset: { Name: 'Cuffs', Group: { Name: 'ItemArms' } }, Color: ['#123456'], Difficulty: 12,
        Property: { LockedBy: 'HighSecurityPadlock', LockMemberNumber: 2, Name: 'HeartLock', HeartLockId: 'lock1', Effect: ['Lock'] } });
    c.Player.Appearance.push(item);
    c.Player.HeartLock.padlocks.ItemArms = { owner: 2, assetName: 'Cuffs', lockId: 'lock1', _fullSnapshot: c.snapshotItem(item) };
    return { c, item };
}

test('control: the R135 item proxy rejects nullish Property and delete', () => {
    const { item } = runtime();
    assert.throws(() => { item.Property = undefined; }, /Cannot assign nullish/);
    assert.throws(() => { item.Property = null; }, /Cannot assign nullish/);
    assert.throws(() => { delete item.Property; }, /Cannot delete/);
});

test('removeLock on an R135 item leaves an empty Property and deletes the config', () => {
    const { c, item } = runtime();
    assert.equal(c.removeLock('ItemArms'), true);
    assert.deepEqual({ ...item.Property }, {});
    assert.equal(c.Player.HeartLock.padlocks.ItemArms, undefined);
});

test('removeLock with removeRestraint still removes the restraint', () => {
    const { c } = runtime();
    let removed = false;
    c.InventoryRemove = () => { removed = true; };
    assert.equal(c.removeLock('ItemArms', { removeRestraint: true }), true);
    assert.equal(removed, true);
});

test('clearAllLocks works on an R135 item', () => {
    const { c, item } = runtime();
    assert.equal(c.clearAllLocks(), 1);
    assert.deepEqual({ ...item.Property }, {});
    assert.equal(c.Player.HeartLock.padlocks.ItemArms, undefined);
});

test('cleanHeartLockProperty does not raise on an R135 item', () => {
    const { c, item } = runtime();
    c.ValidationDeleteLock(item.Property);
    c.cleanHeartLockProperty(c.Player, item);
    assert.deepEqual(c.errors, []);
    assert.deepEqual({ ...item.Property }, {});
});

test('other leftover Property keys are kept when unlocking', () => {
    const { c, item } = runtime();
    item.Property.TypeRecord = { a: 2 };
    assert.equal(c.removeLock('ItemArms'), true);
    assert.deepEqual({ ...item.Property.TypeRecord }, { a: 2 });
});

test('removeRestraint never strips an unrelated item that took over the slot', () => {
    const { c } = runtime();
    c.Player.Appearance[0] = nativeItem({ Asset: { Name: 'Other', Group: { Name: 'ItemArms' } }, Color: [], Difficulty: 0, Property: {} });
    let removed = false;
    c.InventoryRemove = () => { removed = true; };
    c.removeLock('ItemArms', { removeRestraint: true });
    assert.equal(removed, false);
});
