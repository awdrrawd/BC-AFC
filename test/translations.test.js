import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { URL } from 'node:url';

const langs = ['TW', 'CN', 'EN', 'DE', 'FR', 'RU', 'UA'];
const readTable = (ns, lang) => JSON.parse(fs.readFileSync(new URL(`../Translation/${ns}/${lang}.json`, import.meta.url), 'utf8'));
const placeholders = text => [...new Set(text.match(/\{\d+\}/g) ?? [])].sort();

test('all seven AFC/HeartLock locales have matching keys and substitution placeholders', () => {
    for (const ns of ['afc', 'hl']) {
        const en = readTable(ns, 'EN');
        for (const lang of langs) {
            const table = readTable(ns, lang);
            assert.deepEqual(Object.keys(table).sort(), Object.keys(en).sort(), `${ns}/${lang}`);
            for (const key of Object.keys(en)) {
                assert.ok(table[key].trim(), `${lang}/${key}`);
                assert.deepEqual(placeholders(table[key]), placeholders(en[key]), `${lang}/${key}`);
            }
        }
    }
});
