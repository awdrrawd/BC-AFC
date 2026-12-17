// 檢查 AFC 所 hook 的 Bondage Club 函式，在指定的 BC 原始碼中是否仍然存在。
//
//   node scripts/check-bc-compat.mjs <BC 原始碼目錄>
//
// BC 改名或移除函式時，bcModSdk 在執行期才會丟錯；這支腳本把問題提前到 CI。
// 失敗條件只有「存在」；參數列與 scripts/bc-hook-signatures.json 基準不同時只提示（不影響結束碼），
// 因為簽名變更仍需人工對照 hook 的 args 索引與 BC 的 CHANGELOG。
import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HEARTLOCK_PROPERTY_KEYS } from '../src/compat/heartlock-markers.js';

const escape = name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 從 AFC 原始碼取出所有被 hook 的函式名稱（字串常值與 `for (const x of [...]) hook(x` 迴圈）。 */
export function extractHookTargets(sources) {
    const targets = new Set();
    for (const text of sources) {
        for (const match of text.matchAll(/\bhook(?:Function)?\(\s*(['"`])([A-Za-z_][\w.]*)\1/g)) targets.add(match[2]);
        for (const match of text.matchAll(/for\s*\(\s*const\s+(\w+)\s+of\s+\[([^\]]*)\]\s*\)\s*\{?\s*(?:try\s*\{\s*)?hook\(\s*\1\b/g))
            for (const name of match[2].matchAll(/(['"`])([A-Za-z_][\w.]*)\1/g)) targets.add(name[2]);
    }
    return [...targets].sort();
}

/** 回傳在 BC 原始碼文字中找不到的名稱。支援 `Name` 與 `Namespace.method`。 */
export function findMissing(names, bcText) {
    return names.filter(name => {
        const method = name.includes('.') ? name.split('.').pop() : null;
        const n = escape(method ?? name);
        const patterns = method
            ? [`\\b${n}\\s*:\\s*function\\b`, `\\bfunction\\s+${n}\\b`, `\\bstatic\\s+(?:async\\s+)?${n}\\s*\\(`, `^\\s*${n}\\s*\\(.*\\)\\s*\\{`]
            : [`\\bfunction\\s+${n}\\s*\\(`, `\\b(?:var|let|const|class)\\s+${n}\\b`, `^\\s*${n}\\s*=`,
                // 擴充物品（如 HighSecurityPadlock）的 Load/Draw/Click 由 BC 在執行期以
                // globalThis[...] 產生（Scripts/ExtendedItem.js），原始碼中只有 `${名稱}Hook` 版本。
                `\\bfunction\\s+${n}Hook\\s*\\(`];
        return !patterns.some(pattern => new RegExp(pattern, 'm').test(bcText));
    });
}

/** 取出 BC `PropertyData` 已登記的欄位名稱（`new PropertyDataEntry(` 與 `PropertyDataEntry.copyFrom(` 兩種寫法；
 *  `Key: undefined` 只是佔位，不算登記）。R134 起 ItemPropertiesValidate 只保留有登記的欄位。找不到這張表時回傳 null。 */
export function extractPropertyDataKeys(bcText) {
    const start = bcText.search(/\b(?:var|let|const)\s+PropertyData\s*=\s*\{/);
    if (start < 0) return null;
    const end = bcText.indexOf('\n};', start);
    const body = bcText.slice(start, end < 0 ? undefined : end);
    return new Set([...body.matchAll(/^\t([A-Za-z_]\w*):\s*(?:new\s+PropertyDataEntry\(|PropertyDataEntry\.\w+\()/gm)].map(match => match[1]));
}

/** 把 AFC 寫入 Item.Property 的欄位依「BC 是否已登記」分成兩組。 */
export function classifyProperties(ownedKeys, registeredKeys) {
    return {
        registered: ownedKeys.filter(key => registeredKeys.has(key)),
        unregistered: ownedKeys.filter(key => !registeredKeys.has(key)),
    };
}

/** 取出被 hook 函式在 BC 中的參數列（`function Name(a, b=1)` 或 `Name: function Name(a)`）。
 *  找不到宣告（例如執行期產生的擴充物品 Load/Draw/Click）回傳 null。多行參數會壓成單行。 */
export function extractSignatures(names, bcText) {
    const result = {};
    for (const name of names) {
        const method = name.includes('.') ? name.split('.').pop() : name;
        const n = escape(method);
        const match = new RegExp(`(?:\\bfunction\\s+${n}|\\b${n}\\s*:\\s*function(?:\\s+${n})?)\\s*\\(([^)]*)\\)`).exec(bcText);
        result[name] = match ? match[1].replace(/\s+/g, ' ').trim() : null;
    }
    return result;
}

/** 比對基準簽名（scripts/bc-hook-signatures.json）與目前 BC。只回報兩邊都有宣告、但參數列不同者；
 *  新增的 hook 目標（基準沒有）另外列出，提醒更新基準。 */
export function diffSignatures(baseline, current) {
    const changed = [], added = [];
    for (const [name, now] of Object.entries(current)) {
        if (!(name in baseline)) { if (now !== null) added.push(name); continue; }
        const before = baseline[name];
        if (before !== null && now !== null && before !== now) changed.push({ name, before, now });
    }
    return { changed, added };
}

const SIGNATURE_FILE = new URL('./bc-hook-signatures.json', import.meta.url);

function reportSignatures(targets, bcText, update) {
    const current = extractSignatures(targets, bcText);
    if (update) {
        writeFileSync(SIGNATURE_FILE, `${JSON.stringify(current, null, 2)}\n`);
        console.log(`已更新 ${SIGNATURE_FILE.pathname.split('/').pop()}（${Object.keys(current).length} 個 hook 目標）`);
        return;
    }
    if (!existsSync(SIGNATURE_FILE)) { console.log('  · 沒有簽名基準；執行 `npm run check:bc -- <BC 目錄> --update-signatures` 建立'); return; }
    const { changed, added } = diffSignatures(JSON.parse(readFileSync(SIGNATURE_FILE, 'utf8')), current);
    // 僅供參考、不影響缺失判定（同上，避免 bc-compat-issue.mjs 誤讀）。
    if (!changed.length && !added.length) { console.log('hook 目標的參數列與基準相同'); return; }
    for (const { name, before, now } of changed) console.log(`  · 簽名變更 ${name}(${before}) → (${now})：請核對 hook 的 args 索引`);
    if (added.length) console.log(`  · 基準尚無這些 hook 目標：${added.join(', ')}（確認後 --update-signatures）`);
}

function walk(directory, out = []) {
    for (const entry of readdirSync(directory)) {
        if (entry === 'node_modules' || entry === 'Tests' || entry.startsWith('.')) continue;
        const path = join(directory, entry);
        if (statSync(path).isDirectory()) walk(path, out);
        else if (path.endsWith('.js')) out.push(path);
    }
    return out;
}

// 僅供參考、不影響缺失判定：bc-compat-issue.mjs 只認 "  - 名稱" 的缺失清單，所以這裡改用 "·" 當項目符號。
function reportProperties(bcText) {
    const registeredKeys = extractPropertyDataKeys(bcText);
    if (!registeredKeys) { console.error('找不到 BC 的 PropertyData；檢查腳本需要更新'); process.exit(2); }
    const { registered, unregistered } = classifyProperties(HEARTLOCK_PROPERTY_KEYS, registeredKeys);
    console.log(`PropertyData 已登記 ${registeredKeys.size} 個欄位`);
    if (unregistered.length) {
        console.log(`  · AFC 欄位尚未登記（由 compat/r134-heartlock.js 的 ItemPropertiesValidate 補丁保留）：${unregistered.join(', ')}`);
    } else {
        console.log('  · AFC 欄位全部已登記：可移除 compat/r134-heartlock.js 的 ItemPropertiesValidate 補丁');
    }
    if (registered.length) console.log(`  · AFC 欄位已由 BC 登記：${registered.join(', ')}`);
}

function main() {
    const args = process.argv.slice(2);
    const update = args.includes('--update-signatures');
    const bcDir = args.find(arg => !arg.startsWith('--'));
    if (!bcDir) { console.error('用法: node scripts/check-bc-compat.mjs <BC 原始碼目錄> [--update-signatures]'); process.exit(2); }
    const ours = walk('src').map(file => readFileSync(file, 'utf8'));
    const theirs = ['Scripts', 'Screens'].flatMap(dir => { try { return walk(join(bcDir, dir)); } catch (error) { console.warn(`無法讀取 BC 的 ${dir}/:`, error); return []; } });
    if (!theirs.length) { console.error(`在 ${bcDir} 找不到 BC 的 Scripts/ 或 Screens/ 目錄`); process.exit(2); }
    const targets = extractHookTargets(ours);
    const bcText = theirs.map(file => readFileSync(file, 'utf8')).join('\n');
    const missing = findMissing(targets, bcText);
    console.log(`BC 原始碼檔案 ${theirs.length} 個；AFC hook 目標 ${targets.length} 個`);
    reportProperties(bcText);
    reportSignatures(targets, bcText, update);
    if (missing.length) {
        console.error(`\n以下 ${missing.length} 個 hook 目標在 BC 中找不到：\n  - ${missing.join('\n  - ')}`);
        process.exit(1);
    }
    console.log('所有 hook 目標都存在');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
