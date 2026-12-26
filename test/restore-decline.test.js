import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { URL } from 'node:url';

function setup({ entry = { memberNumber: 2 }, choice = 'keep', inRoom = true } = {}) {
    const log = { beeps: [], notices: [], removed: 0, asked: 0, incoming: null };
    const state = { entry };
    const context = vm.createContext({
        Player: { MemberNumber: 1, Name: 'Me' },
        ChatRoomCharacter: inRoom ? [{ MemberNumber: 2, Name: 'B' }] : [],
        pendingRestoreOut: {}, pendingRestoreInc: {},
        STAGE: { DATING: 0 }, PROPOSE_EXPIRE_MS: 1, MAX_AFC_LOVERS: 20,
        BEEP: { RESTORE_PROPOSE: 'propose', RESTORE_ACCEPT: 'accept', RESTORE_DECLINE: 'decline', BREAKUP: 'breakup' },
        t: key => key, chatLocalNotice: text => log.notices.push(text),
        sendBeep: (target, type, extra) => log.beeps.push({ type, ...extra }),
        isAFCLover: () => !!state.entry, getLoverEntry: () => state.entry,
        canAddLover: () => true, targetHasLoverRoom: () => true, peerEntryFor: () => undefined,
        removeLover: () => { state.entry = undefined; log.removed++; },
        initiateBreakup: () => { state.entry = undefined; log.removed++; },
        setRestoreHold: (num, hold) => { if (state.entry) state.entry.restoreHold = hold; },
        updateLastSeen() {}, upsertLover() {},
        scheduleOutgoing: (store, key) => { store[key] = {}; },
        clearRequest: (store, key) => { delete store[key]; },
        showIncoming: options => { log.incoming = options; },
        chooseInAFC: async () => { log.asked++; return choice; },
    });
    const source = fs.readFileSync(new URL('../src/features/relationships/restore.js', import.meta.url), 'utf8')
        .replace(/^import .*;\r?\n/gm, '').replace(/export /g, '');
    vm.runInContext(source, context);
    const request = (final = false) => { context.pendingRestoreOut[2] = { final }; };
    return { context, log, state, request };
}

test('unsolicited decline cannot delete or prompt', async () => {
    const r = setup();
    await r.context.handleRestoreDeclined(2, 'B');
    assert.deepEqual([r.log.asked, r.log.removed], [0, 0]);
});

test('keeping holds further automatic requests and deletes nothing', async () => {
    const r = setup();
    r.request();
    await r.context.handleRestoreDeclined(2, 'B');
    assert.equal(r.state.entry.restoreHold, true);
    assert.equal(r.log.removed, 0);
});

test('ending the relationship removes it', async () => {
    const r = setup({ choice: 'breakup' });
    r.request();
    await r.context.handleRestoreDeclined(2, 'B');
    assert.equal(r.log.removed, 1);
});

test('resend is final, and a second decline removes both sides', async () => {
    const r = setup({ choice: 'resend' });
    r.request();
    await r.context.handleRestoreDeclined(2, 'B');
    assert.equal(r.log.beeps.at(-1).Final, true);
    assert.equal(r.context.pendingRestoreOut[2].final, true);
    await r.context.handleRestoreDeclined(2, 'B');
    assert.equal(r.log.beeps.at(-1).type, 'breakup');
    assert.equal(r.log.removed, 1);
});

test('resend with the peer gone keeps the record', async () => {
    const r = setup({ choice: 'resend', inRoom: false });
    r.request();
    await r.context.handleRestoreDeclined(2, 'B');
    assert.equal(r.log.beeps.length, 0);
    assert.equal(r.log.removed, 0);
});

test('a requester without a record is only told about the decline', async () => {
    const r = setup({ entry: null });
    r.request();
    await r.context.handleRestoreDeclined(2, 'B');
    assert.deepEqual(r.log.notices, ['restoreDeclined']);
    assert.equal(r.log.asked, 0);
});

test('declining an incoming request replies to the sender', () => {
    const r = setup({ entry: null });
    r.context.handleIncomingRestore(2, 'B', 0, 1, 1);
    r.log.incoming.onDecline();
    assert.equal(r.log.beeps.at(-1).type, 'decline');
});
