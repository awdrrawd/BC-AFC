// ════════════════════════════════════════
//  AFC module: dialog.js
//  在角色關係子選單注入 AFC 對話選項（申請 / 恢復 / 訂婚 / 求婚 / 解除）
//
//  設計重點：
//  1. 選項本身是「靜態」的：五個選項永遠都在 C.Dialog 裡，是否顯示交給 BC 原生的
//     Prerequisite 機制（DialogPrerequisite 在每次 Reload 時重新求值）。注入端不必
//     追蹤 Can* 狀態，也就不需要定時輪詢。
//  2. 注入時機由 hooks 決定（對話表重建、進入對話模式），一律在 BC 建立按鈕格線之前
//     同步完成；BC 的 Reload 排在 Promise 佇列，晚於同步注入。
//  3. 每個選項帶 Group = AFC_DIALOG_GROUP。BC R134 會把它輸出成按鈕的 data-group，
//     圖示 CSS 以此辨識「這是 AFC 的按鈕」，不需要 MutationObserver。
// ════════════════════════════════════════

import { t, detectLang } from '../../i18n/i18n.js';

export const AFC_MARKER = '__AFC__';
const AFC_LANG = '__AFC_LANG__';
/** 同時是按鈕上的 data-group 值（見 ui/relationships/dialog-icon.js 的 CSS）。 */
export const AFC_DIALOG_GROUP = 'AFC';

// [marker, Option 字串 key, Result 字串 key, 點擊後呼叫的函式, Prerequisite]
// Prerequisite / Function 都是 window.ChatRoomAFC*（見 propose.js）；
// 函式不存在或丟錯時 BC 會視為 false 並記錄，不會破壞整個選單。
const OPTIONS = [
    ['propose', 'dPropose', 'dProposeR', 'ChatRoomAFCPropose()',       'ChatRoomAFCCanPropose()'],
    ['restore', 'dRestore', 'dRestoreR', 'ChatRoomAFCRestore()',       'ChatRoomAFCCanRestore()'],
    ['engage',  'dEngage',  'dEngageR',  'ChatRoomAFCProposeEngage()', 'ChatRoomAFCCanProposeEngage()'],
    ['marry',   'dMarry',   'dMarryR',   'ChatRoomAFCProposeMarry()',  'ChatRoomAFCCanProposeMarry()'],
    ['breakup', 'dBreakup', 'dBreakupR', 'ChatRoomAFCBreakup()',       'ChatRoomAFCCanBreakup()'],
];

const isBackLine = d => d?.Stage === 'RelationshipSubmenu' && d?.NextStage === '10';

function makeEntry([marker, option, result, fn, prerequisite], lang) {
    return {
        Stage:        'RelationshipSubmenu',
        NextStage:    '0',
        Option:       t(option),
        Result:       t(result),
        Function:     fn,
        Prerequisite: prerequisite,
        Group:        AFC_DIALOG_GROUP,
        Trait:        null,
        [AFC_MARKER]: marker,
        [AFC_LANG]:   lang,
    };
}

// 五個選項都在、順序正確、緊貼在「返回」之前、語言沒變 → 不需要任何改動。
function isCurrent(dialog, backIndex, lang) {
    const start = backIndex - OPTIONS.length;
    if (start < 0) return false;
    return OPTIONS.every(([marker], i) => {
        const entry = dialog[start + i];
        return entry?.[AFC_MARKER] === marker && entry[AFC_LANG] === lang;
    }) && dialog.reduce((count, d) => count + (d?.[AFC_MARKER] ? 1 : 0), 0) === OPTIONS.length;
}

/**
 * 確保角色的關係子選單含有 AFC 選項。冪等：已就緒時不動陣列，回傳 false。
 * @returns {boolean} 是否修改了 C.Dialog（呼叫端據此決定要不要重建按鈕格線）
 */
export function injectAFCDialogs(C) {
    const dialog = C?.Dialog;
    if (!Array.isArray(dialog) || dialog.length === 0) return false;

    const lang = detectLang();
    const currentBack = dialog.findIndex(isBackLine);
    if (currentBack === -1) return false;          // 本人 / NPC：沒有關係子選單
    if (isCurrent(dialog, currentBack, lang)) return false;

    removeAFCDialogs(C);
    const backIndex = dialog.findIndex(isBackLine);
    dialog.splice(backIndex, 0, ...OPTIONS.map(option => makeEntry(option, lang)));
    return true;
}

/** 移除所有 AFC 選項（AFC 卸載時使用）。@returns {boolean} 是否有移除 */
export function removeAFCDialogs(C) {
    const dialog = C?.Dialog;
    if (!Array.isArray(dialog)) return false;
    let removed = false;
    for (let i = dialog.length - 1; i >= 0; i--) {
        if (dialog[i]?.[AFC_MARKER]) { dialog.splice(i, 1); removed = true; }
    }
    return removed;
}
