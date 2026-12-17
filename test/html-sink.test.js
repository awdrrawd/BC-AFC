import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { URL } from 'node:url';
import { escapeHtml } from '../src/util/text.js';

const PAYLOAD = '<img src=x onerror=alert(1)>';

test('escapeHtml neutralises every HTML metacharacter', () => {
    assert.equal(escapeHtml(PAYLOAD), '&lt;img src=x onerror=alert(1)&gt;');
    assert.equal(escapeHtml(`&<>"'`), '&amp;&lt;&gt;&quot;&#39;');
    assert.equal(escapeHtml('&lt;'), '&amp;lt;');      // 不會被當成已跳脫而放行
    assert.equal(escapeHtml(42), '42');
    assert.equal(escapeHtml('plain 文字 ♥'), 'plain 文字 ♥');
});

test('chatLocalNotice escapes untrusted text before it reaches ChatRoomSendLocal (HTML sink)', () => {
    // util.js 會連帶載入整個 i18n 引擎（需要瀏覽器環境），故只取出 chatLocalNotice 本體在沙箱中執行。
    const source = fs.readFileSync(new URL('../src/util/util.js', import.meta.url), 'utf8');
    const match = source.match(/export function chatLocalNotice[^\n]*/);
    assert.ok(match, 'chatLocalNotice definition not found');
    const sent = [];
    const sandbox = { escapeHtml, ChatRoomSendLocal: html => sent.push(html) };
    vm.runInNewContext(`${match[0].replace('export ', '')}; chatLocalNotice(${JSON.stringify(`${PAYLOAD} 想成為你的拓展戀人`)});`, sandbox);
    assert.equal(sent.length, 1);
    assert.ok(sent[0].startsWith('[AFC] '));
    assert.ok(!sent[0].includes('<'), 'no raw tag may reach the sink');
    assert.ok(sent[0].includes('&lt;img'));
});
