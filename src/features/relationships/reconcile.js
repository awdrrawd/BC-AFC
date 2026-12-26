// ════════════════════════════════════════
//  AFC module: reconcile.js
//  房內雙向對帳（自動補齊不對稱的戀人關係）
//    - 我有他、他沒我 → 我是資料保有方 → 自動送恢復申請（節流），對方點同意即補回；
//      對方拒絕後由玩家決定解除／重新發送／保留，之後不再自動送
//    - 他有我、我沒他 → 必須由玩家確認恢復；
//      否則保留現有手動恢復入口（ChatRoomAFCCanRestore）交給玩家決定
// ════════════════════════════════════════

import { pendingRestoreOut } from '../../core/state.js';
import { isAFCLover, targetHasAFC, reconcileStage, updateLastSeen, getLoverEntry, setRestoreHold } from './lovers.js';
import { proposeRestore } from './restore.js';
import { peerEntryFor } from './lover-model.js';

export function reconcileWithRoom() {
    for (const C of ChatRoomCharacter ?? []) {
        if (!C?.MemberNumber || C.MemberNumber === Player.MemberNumber) continue;
        // 見面即更新最後見面（單向本地紀錄；對方有無 AFC 都算）
        if (isAFCLover(C.MemberNumber)) updateLastSeen(C.MemberNumber);
        if (!targetHasAFC(C)) continue;
        const num    = C.MemberNumber;
        const iHaveC = isAFCLover(num);
        // 對方廣播的內容不可信：一律經清理後才讀。
        const theirEntryOfMe = peerEntryFor(C, Player.MemberNumber);
        const cHasMe = !!theirEntryOfMe;

        if (iHaveC && !cHasMe) {
            if (!pendingRestoreOut[num] && !getLoverEntry(num)?.restoreHold) proposeRestore(C, true);
        } else if (iHaveC && cHasMe) {
            // 雙方都有彼此 → 校正關係階段/日期，修復並防止「一方訂婚、一方結婚」的不一致。
            // 對方廣播的 lovers 內含「對方眼中的我們關係」（stage/stageDate/startDate）。
            // 兩端各自向較高階段收斂，最終一致；升格會 broadcast，另一端下次同步即同步。
            setRestoreHold(num, false);   // 雙方已一致，解除暫停
            reconcileStage(num, theirEntryOfMe.stage, theirEntryOfMe.stageDate, theirEntryOfMe.startDate);
        }
    }
}
