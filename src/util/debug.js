// ════════════════════════════════════════
//  AFC module: debug.js — 除錯開關
//  開啟：localStorage.setItem('AFC_DEBUG', '1') 後重新整理；關閉：localStorage.removeItem('AFC_DEBUG')
//  僅控制診斷訊息；錯誤與警告一律照常輸出。
// ════════════════════════════════════════

export function isDebug() {
    try { return globalThis.localStorage?.getItem('AFC_DEBUG') === '1'; }
    catch { return false; } // 儲存空間被封鎖時視為關閉
}

export function debugLog(...args) {
    if (isDebug()) console.log(...args);
}
