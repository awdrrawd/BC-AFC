import test from 'node:test';
import console from 'node:console';
import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { URL } from 'node:url';
import { AFC_ICON } from '../src/core/icon.js';

// 把數個 ES module 合併進同一個 vm context（去掉 import / export），模擬打包後的單一作用域。
function load(files, extra = {}) {
    const context = vm.createContext({ console, ...extra });
    for (const file of files) {
        vm.runInContext(fs.readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')
            .replace(/^import [\s\S]*?;\r?\n/gm, '').replace(/export /g, ''), context);
    }
    return context;
}

function dialogContext(lang = { value: 'EN' }) {
    return load(['features/relationships/dialog.js'], {
        t: key => `${lang.value}:${key}`, detectLang: () => lang.value,
    });
}

const menu = () => [
    { Stage: '10', NextStage: 'RelationshipSubmenu', Option: '(Manage)' },
    { Stage: 'RelationshipSubmenu', NextStage: '0', Option: '(Native lover request)' },
    { Stage: 'RelationshipSubmenu', NextStage: '10', Option: '(Back)' },
    { Stage: 'Other', NextStage: '0', Option: '(Other)' },
];
const afc = C => C.Dialog.filter(d => d.__AFC__);

test('injects all five options as static entries gated by BC Prerequisite, right before Back', () => {
    const c = dialogContext();
    const C = { Dialog: menu() };
    assert.equal(c.injectAFCDialogs(C), true);
    assert.deepEqual(afc(C).map(d => d.__AFC__), ['propose', 'restore', 'engage', 'marry', 'breakup']);
    for (const entry of afc(C)) {
        assert.equal(entry.Stage, 'RelationshipSubmenu');
        assert.equal(entry.NextStage, '0');
        assert.match(entry.Prerequisite, /^ChatRoomAFCCan\w+\(\)$/);
        assert.match(entry.Function, /^ChatRoomAFC\w+\(\)$/);
        assert.equal(entry.Group, 'AFC');
    }
    const back = C.Dialog.findIndex(d => d.NextStage === '10');
    assert.equal(C.Dialog.indexOf(afc(C).at(-1)), back - 1);
    assert.equal(C.Dialog.length, menu().length + 5);
});

test('every Prerequisite and Function is a global that propose.js really defines', () => {
    const source = fs.readFileSync(new URL('../src/features/relationships/propose.js', import.meta.url), 'utf8');
    const c = dialogContext();
    const C = { Dialog: menu() };
    c.injectAFCDialogs(C);
    for (const entry of afc(C)) {
        for (const call of [entry.Prerequisite, entry.Function])
            assert.match(source, new RegExp(`window\\.${call.replace('()', '')}\\s*=\\s*function`), `${call} is defined on window`);
    }
});

test('injection is idempotent and never touches an up-to-date array', () => {
    const c = dialogContext();
    const C = { Dialog: menu() };
    c.injectAFCDialogs(C);
    const snapshot = [...C.Dialog];
    for (let i = 0; i < 100; i++) assert.equal(c.injectAFCDialogs(C), false);
    assert.deepEqual(C.Dialog, snapshot);
    C.Dialog.forEach((entry, i) => assert.equal(entry, snapshot[i], 'same objects are kept'));
});

test('recovers when BC rebuilds, or an outside party removes entries, and never duplicates', () => {
    const c = dialogContext();
    const C = { Dialog: menu() };
    c.injectAFCDialogs(C);
    C.Dialog = menu();                                        // CharacterBuildDialog replaced the array
    assert.equal(c.injectAFCDialogs(C), true);
    assert.equal(afc(C).length, 5);
    C.Dialog.splice(C.Dialog.findIndex(d => d.__AFC__), 2);   // partial removal
    assert.equal(c.injectAFCDialogs(C), true);
    assert.deepEqual(afc(C).map(d => d.__AFC__), ['propose', 'restore', 'engage', 'marry', 'breakup']);
    const extra = C.Dialog.splice(C.Dialog.findIndex(d => d.__AFC__), 1)[0];
    C.Dialog.push(extra);                                     // out of order / misplaced
    c.injectAFCDialogs(C);
    assert.deepEqual(afc(C).map(d => d.__AFC__), ['propose', 'restore', 'engage', 'marry', 'breakup']);
    assert.equal(C.Dialog.length, menu().length + 5);
});

test('a language change refreshes the option text in place of the old entries', () => {
    const lang = { value: 'EN' };
    const c = dialogContext(lang);
    const C = { Dialog: menu() };
    c.injectAFCDialogs(C);
    assert.equal(afc(C)[0].Option, 'EN:dPropose');
    lang.value = 'TW';
    assert.equal(c.injectAFCDialogs(C), true);
    assert.equal(afc(C).length, 5);
    assert.equal(afc(C)[0].Option, 'TW:dPropose');
    assert.equal(afc(C)[0].Result, 'TW:dProposeR');
});

test('characters without a relationship submenu (self, NPC, empty) are left alone', () => {
    const c = dialogContext();
    for (const C of [null, {}, { Dialog: [] }, { Dialog: [{ Stage: '0', NextStage: '0' }] }]) {
        assert.equal(c.injectAFCDialogs(C), false);
    }
});

test('removeAFCDialogs restores the original array contents', () => {
    const c = dialogContext();
    const C = { Dialog: menu() };
    c.injectAFCDialogs(C);
    assert.equal(c.removeAFCDialogs(C), true);
    assert.deepEqual(C.Dialog, menu());
    assert.equal(c.removeAFCDialogs(C), false);
});

test('BC button grid indexes stay aligned: injecting before the grid is built keeps every data-index valid', () => {
    // BC R134 _ReloadButtonGrid：按鈕在 reset 時依 C.Dialog.map 建立，點擊時以 data-index 回查 C.Dialog[index]。
    const c = dialogContext();
    const C = { Dialog: menu() };
    c.injectAFCDialogs(C);
    const grid = C.Dialog.map((dialog, index) => ({ index, dialog, group: dialog.Group }));
    for (const button of grid) assert.equal(C.Dialog[button.index], button.dialog);
    assert.equal(C.Dialog[grid.find(b => b.dialog.NextStage === '10').index].Option, '(Back)');
    assert.equal(grid.filter(b => b.group === 'AFC').length, 5);
});

// ── 圖示 ─────────────────────────────────────────────────

function pngBytes(dataUri) {
    const match = dataUri.match(/^data:image\/png;base64,([A-Za-z0-9+/]+=*)$/);
    assert.ok(match, 'valid PNG data URI');
    const bytes = Buffer.from(match[1], 'base64');
    assert.deepEqual([...bytes.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    return bytes;
}

function iconContext() {
    return load(['core/icon.js', 'features/relationships/dialog.js', 'ui/relationships/dialog-icon.js'], {
        t: key => key, detectLang: () => 'EN',
    });
}

test('AFC icon is one shared inline PNG whose size matches the source image and stays small', () => {
    const bytes = pngBytes(AFC_ICON);
    const source = fs.readFileSync(new URL('../Images/AFC-ICON.png', import.meta.url));
    assert.equal(bytes.readUInt32BE(16), source.readUInt32BE(16), 'width follows Images/AFC-ICON.png');
    assert.equal(bytes.readUInt32BE(20), source.readUInt32BE(20), 'height follows Images/AFC-ICON.png');
    assert.ok(bytes.length < 8192, `icon is ${bytes.length} bytes`);
});

test('the preferences button and the dialog buttons use that same icon (no hosted icon URL left)', () => {
    const settings = fs.readFileSync(new URL('../src/ui/settings-page.js', import.meta.url), 'utf8');
    assert.match(settings, /Image:\s*AFC_ICON\b/);
    const sources = ['core/config.js', 'ui/settings-page.js', 'ui/relationships/dialog-icon.js']
        .map(file => fs.readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')).join('\n');
    assert.doesNotMatch(sources, /AFC_SETTINGS_IMAGE|AFC-ICON\.png"/);
    assert.ok(vm.runInContext('dialogIconCss()', iconContext()).includes(AFC_ICON), 'dialog CSS embeds the shared icon');
});

test('icon CSS targets only AFC dialog buttons through the same group the entries carry', () => {
    const c = iconContext();
    const css = vm.runInContext('dialogIconCss()', c);
    const group = vm.runInContext('AFC_DIALOG_GROUP', c);
    assert.ok(css.includes(`.dialog-dialog-button[data-group="${group}"] > .button-label::before`));
    assert.ok(css.includes('url("data:image/png;base64,'));
    assert.doesNotMatch(css, /\bcontent:\s*"[^"]+"/, 'the pseudo-element is an image, not text');
});

test('icon style is installed once and removed when the registry is disposed', () => {
    const children = [];
    const document = {
        head: { appendChild: el => children.push(el) },
        getElementById: id => children.find(el => el.id === id) ?? null,
        createElement: () => ({ remove() { children.splice(children.indexOf(this), 1); } }),
    };
    const c = load(['core/icon.js', 'features/relationships/dialog.js', 'ui/relationships/dialog-icon.js'], {
        t: key => key, detectLang: () => 'EN', document,
    });
    const disposers = [];
    const registry = { add: fn => disposers.push(fn) };
    c.installDialogIconStyle(registry);
    c.installDialogIconStyle(registry);                 // 重複安裝不會留下第二份
    assert.equal(children.length, 1);
    assert.equal(children[0].id, 'afc-dialog-style');
    disposers.forEach(fn => fn());
    assert.equal(children.length, 0);
});

// ── hooks ────────────────────────────────────────────────

function hookRuntime({ current = null, mode = 'dialog' } = {}) {
    const hooks = {};
    const reloads = [];
    const lang = { value: 'EN' };
    const c = load(['core/icon.js', 'features/relationships/dialog.js', 'ui/relationships/dialog-icon.js', 'hooks/relationship-visual.js'], {
        t: key => key, detectLang: () => lang.value,
        reportError: (...args) => { throw new Error(`unexpected reportError: ${args[0]} ${args[1]?.message ?? ''}`); },
        STAGE_COLOR: {}, getSharedSettings: () => ({}), stageLabel: () => '', isAFCLover: () => false,
        CurrentCharacter: current, DialogMenuMode: mode, ChatRoomCharacter: [],
        DialogMenuMapping: { dialog: { Reload: (...args) => { reloads.push(args); return Promise.resolve(true); } } },
        document: { head: { appendChild() {} }, getElementById: () => null, createElement: () => ({ remove() {} }) },
    });
    const registry = {
        hook: (name, priority, fn) => { hooks[name] = { priority, fn }; },
        add: fn => { registry.disposers.push(fn); },
        disposers: [],
    };
    c.installRelationshipDialogHooks(registry);
    return { c, hooks, reloads, registry };
}

test('CharacterBuildDialog hook injects synchronously after BC rebuilt the dialog (before the queued grid reload)', () => {
    const { hooks } = hookRuntime();
    const C = { Dialog: [] };
    const order = [];
    const result = hooks.CharacterBuildDialog.fn([C], () => { C.Dialog = menu(); order.push('native'); return 'native result'; });
    assert.equal(result, 'native result');
    assert.equal(afc(C).length, 5);
    assert.deepEqual(order, ['native']);
});

test('DialogChangeMode hook injects only for the dialog mode and always forwards to BC', () => {
    const C = { Dialog: menu() };
    const { c, hooks } = hookRuntime({ current: C });
    // 安裝時對話已開啟 → 已補注入
    assert.equal(afc(C).length, 5);
    C.Dialog = menu();
    c.CurrentCharacter = C;
    let forwarded = 0;
    hooks.DialogChangeMode.fn(['items', true], () => { forwarded++; });
    assert.equal(afc(C).length, 0, 'other modes do not inject');
    hooks.DialogChangeMode.fn(['dialog', true], () => { forwarded++; });
    assert.equal(afc(C).length, 5);
    assert.equal(forwarded, 2);
});

test('installing while a dialog is already open rebuilds the button grid exactly once', () => {
    const { reloads } = hookRuntime({ current: { Dialog: menu() } });
    assert.equal(reloads.length, 1);
    assert.equal(JSON.stringify(reloads[0]), JSON.stringify([null, { reset: true }]));
    assert.equal(hookRuntime({ current: { Dialog: [] } }).reloads.length, 0);
});

test('a failing injection never breaks the native dialog build', () => {
    const { hooks, c } = hookRuntime();
    c.reportError = () => {};
    const C = { get Dialog() { throw Error('boom'); } };
    assert.equal(hooks.CharacterBuildDialog.fn([C], () => 'ok'), 'ok');
});

test('disposing the registry removes injected entries and rebuilds the grid; no polling timer is used', () => {
    const C = { Dialog: menu() };
    const { registry, reloads } = hookRuntime({ current: C });
    assert.equal(afc(C).length, 5);
    reloads.length = 0;
    registry.disposers.forEach(fn => fn());
    assert.deepEqual(C.Dialog, menu());
    assert.equal(reloads.length, 1);
    const source = fs.readFileSync(new URL('../src/hooks/relationship-visual.js', import.meta.url), 'utf8');
    assert.doesNotMatch(source, /\.interval\(|setInterval/);
});
