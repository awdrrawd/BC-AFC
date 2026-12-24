// ════════════════════════════════════════
//  HeartLock module: util.js
//  執行期通用工具
// ════════════════════════════════════════


import { reportError } from '../../util/report.js';
import { debugLog } from '../../util/debug.js';
export function log(...a) { debugLog('🐈‍⬛ [HeartLock]', ...a); }
export function clone(v)  { return JSON.parse(JSON.stringify(v)); }
export function wait(ms)  { return new Promise(r => setTimeout(r, ms)); }
const DEFAULT_WAIT_MS = 30000;
/** 輪詢直到 fn() 為真。回傳 true；逾時回傳 false（呼叫端必須處理）。
 *  永遠有上限：timeout 未給或 <= 0 時採用預設 30 秒，不會無限等待。 */
export async function waitFor(fn, timeout = DEFAULT_WAIT_MS, interval = 100) {
    const limit = timeout > 0 ? timeout : DEFAULT_WAIT_MS;
    const start = Date.now();
    while (true) {
        try { if (fn()) return true; } catch (error) { reportError('waitFor predicate', error); }
        if (Date.now() - start > limit) return false;
        await wait(interval);
    }
}

