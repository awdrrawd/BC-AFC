// ════════════════════════════════════════
//  HeartLock module: state.js
//  全域執行期狀態（單一物件，跨模組共用同一參照 → 直接改屬性即可）
// ════════════════════════════════════════

import { TAB_OVERVIEW } from './config.js';

export const state = {
    lifecycle: { initialized: false, assetCreated: false },
    timers: { vibe: null, vibeAnimation: null, unlockCheck: null, integrity: null },
    vibe: { cycle: 0, animationUntil: 0, animationLevel: 0 },
    operations: {
        lastRestoreMessage: 0,
        restoring: false,
        unlocking: false,
        applyingLock: false,
        serverSync: false,
        sendingResist: false,
        timerUnlocking: false,
    },
    panel: {
        tab: TAB_OVERVIEW, targetChar: null, groupName: null,
        timerInput: 0, noteEditing: false, ctlEditing: false, noteDraft: null,
        ctlVibe: 'off', ctlOrg: 'normal',
        dpYear: 2026, dpMonth: 1, dpDay: 1, dpHour: 0, dpMin: 0,
    },
};


// 因相依物件（如 Echo 拘束）尚未載入而無法復原的部位 → 暫掛，下次登入/刷新再試
export const _pendingRestore = new Set();

// InventoryLock 等「上鎖動作本身拋錯」的復原失敗次數（部位 → 次數）。
// 與 _pendingRestore 分開：那是「相依物件未載入」，這是「動作失敗」，提示與處置不同。
export const _restoreFailures = new Map();
export const MAX_RESTORE_ATTEMPTS = 3;

/** 該部位是否已暫停自動復原（相依物件未載入，或復原失敗達上限）。 */
export function isRestoreSuspended(gn) {
    return _pendingRestore.has(gn) || (_restoreFailures.get(gn) ?? 0) >= MAX_RESTORE_ATTEMPTS;
}
