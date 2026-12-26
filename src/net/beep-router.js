// ════════════════════════════════════════
//  AFC module: beep-router.js
//  Beep 解析與分派（含傳輸層 ACK 與可靠訊息冪等去重）
// ════════════════════════════════════════

import { AFC_BEEP_TYPE, BEEP, STAGE, LEGACY_IGNORED_BEEPS } from '../core/config.js';
import { _recentBeepKeys } from '../core/state.js';
import { _sendHidden, _clearAck } from './beep.js';
import { peerName } from './hidden-beep.js';
import { sanitizeStage, sanitizeTimestamp } from '../features/relationships/lover-model.js';
import { t } from '../i18n/i18n.js';
import { chatLocalNotice } from '../util/util.js';
import { handleIncomingProposal, handleAccepted } from '../features/relationships/propose.js';
import { handleIncomingRestore, handleRestoreAccepted, handleRestoreDeclined } from '../features/relationships/restore.js';
import { handleIncomingStageProposal, handleAcceptedStage } from '../features/relationships/stage.js';
import { isAFCLover, removeLover } from '../features/relationships/lovers.js';

export function parseBeep(data) {
    if (!data) return;
    // 注意：BC 原生戀人申請（BeepType:"Lovers"）改由 AccountBeep listener 直接處理
    if (data.BeepType !== AFC_BEEP_TYPE) return;

    const from     = data.MemberNumber;
    const fromName = peerName(data.MemberName, `#${from}`);
    // 對方自報名稱屬於不可信輸入：一律經 peerName 過濾（字串、去控制字元、限長）。
    const senderName   = peerName(data.SenderName,   fromName);
    const receiverName = peerName(data.ReceiverName, fromName);

    // ── 傳輸層 ACK：收到對方的 ACK → 停止重送 ──────────────
    if (data.Message === BEEP.ACK_T) { _clearAck(data.AckId); return; }

    // ── 可靠訊息（帶 _mid）：先回 ACK，再冪等去重 ──────────
    if (data._mid) {
        _sendHidden(from, BEEP.ACK_T, { AckId: data._mid });
        const key = `${from}:${data._mid}`;           // 以寄件者區分，避免他人撞掉別人的訊息
        if (_recentBeepKeys.has(key)) return;         // 重複投遞：只回 ACK，不重做
        _recentBeepKeys.add(key);
        if (_recentBeepKeys.size > 500) {
            // 防無限增長：清掉最舊的一半
            const arr = [..._recentBeepKeys];
            for (let i = 0; i < 250; i++) _recentBeepKeys.delete(arr[i]);
        }
    }

    switch (data.Message) {
        case BEEP.PROPOSE:
            handleIncomingProposal(from, senderName); break;
        case BEEP.PROPOSE_ACK:
            chatLocalNotice(t('proposeAck', fromName)); break;
        case BEEP.ACCEPT:
            handleAccepted(from, receiverName); break;
        case BEEP.ACCEPT_ACK:
            break;
        case BEEP.RESTORE_PROPOSE:
            handleIncomingRestore(from, senderName, sanitizeStage(data.Stage),
                                  sanitizeTimestamp(data.StartDate), sanitizeTimestamp(data.StageDate),
                                  data.Final === true); break;
        case BEEP.RESTORE_ACCEPT:
            handleRestoreAccepted(from, receiverName, sanitizeStage(data.Stage),
                                  sanitizeTimestamp(data.StartDate), sanitizeTimestamp(data.StageDate)); break;

        case BEEP.RESTORE_DECLINE:
            handleRestoreDeclined(from, receiverName); break;

        case BEEP.PROPOSE_ENGAGE:
            handleIncomingStageProposal(from, senderName, STAGE.ENGAGED); break;
        case BEEP.PROPOSE_MARRY:
            handleIncomingStageProposal(from, senderName, STAGE.MARRIED); break;
        case BEEP.ACCEPT_ENGAGE:
            handleAcceptedStage(from, receiverName, STAGE.ENGAGED); break;
        case BEEP.ACCEPT_MARRY:
            handleAcceptedStage(from, receiverName, STAGE.MARRIED); break;

        case BEEP.BREAKUP:
            if (isAFCLover(from)) {
                removeLover(from);
                chatLocalNotice(t('breakupOther', fromName));
            }
            break;
        // 房名分享已改走 AccountBeep（見 parseAccountBeep），Hidden 不再處理 ROOM_NAME
        default:
            // 舊版授權握手已移除；舊客戶端仍可能送來，靜默忽略。
            if (!LEGACY_IGNORED_BEEPS.has(data.Message)) console.warn("🐈‍⬛ [AFC] ⚠️ 未知 Beep:", data.Message);
    }
}
