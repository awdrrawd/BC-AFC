// ════════════════════════════════════════
//  AFC module: restore.js
//  關係恢復流程（雙方資料不對稱時補齊，並保留原始關係日期與階段）
// ════════════════════════════════════════

import { STAGE, BEEP, PROPOSE_EXPIRE_MS, MAX_AFC_LOVERS } from '../../core/config.js';
import { pendingRestoreOut, pendingRestoreInc } from '../../core/state.js';
import { t } from '../../i18n/i18n.js';
import { chatLocalNotice } from '../../util/util.js';
import { sendBeep } from '../../net/beep.js';
import { isAFCLover, getLoverEntry, updateLastSeen, upsertLover, canAddLover, targetHasLoverRoom, removeLover, setRestoreHold } from './lovers.js';
import { peerEntryFor } from './lover-model.js';
import { initiateBreakup } from './breakup.js';
import { chooseInAFC } from '../../ui/confirmation.js';
import { clearRequest, scheduleOutgoing, showIncoming } from './request-manager.js';

// final：重新發送的最後一次申請，對方再拒絕就刪除關係。只有我保有資料時才成立。
export function proposeRestore(C, quiet = false, final = false) {
    const target = C.MemberNumber;
    if (!canAddLover(target)) { if (!quiet) chatLocalNotice(t('loverLimit', MAX_AFC_LOVERS)); return; }
    if (!targetHasLoverRoom(C)) { if (!quiet) chatLocalNotice(t('targetLoverLimit', C.Name, MAX_AFC_LOVERS)); return; }
    const iHaveC = isAFCLover(target);
    const theirEntry = peerEntryFor(C, Player.MemberNumber);
    const cHasMe = !!theirEntry;

    let stage, startDate, stageDate;
    if (iHaveC && !cHasMe) {
        // 情況B：我有對方的記錄，傳給對方
        const myEntry = getLoverEntry(target);
        if (!myEntry) return;
        stage = myEntry.stage; startDate = myEntry.startDate; stageDate = myEntry.stageDate;
    } else if (!iHaveC && cHasMe) {
        // 情況A：對方有我的記錄，讀取後傳
        stage = theirEntry.stage; startDate = theirEntry.startDate; stageDate = theirEntry.stageDate;
    } else { return; }

    sendBeep(target, BEEP.RESTORE_PROPOSE, {
        SenderName: Player.Name,
        Stage:      stage     ?? STAGE.DATING,
        StartDate:  startDate ?? Date.now(),
        StageDate:  stageDate ?? Date.now(),
        Final:      final,
    });
    scheduleOutgoing(pendingRestoreOut, target, PROPOSE_EXPIRE_MS);
    pendingRestoreOut[target].final = final;
    if (!quiet) chatLocalNotice(t('restoreSent', C.Name));
}

export function handleIncomingRestore(senderNum, senderName, stage, startDate, stageDate, final = false) {
    if (pendingRestoreInc[senderNum]) return;
    if (!canAddLover(senderNum)) { chatLocalNotice(t('loverLimit', MAX_AFC_LOVERS)); return; }
    const uiId = `el-restore-${senderNum}`;
    showIncoming({
        store: pendingRestoreInc, key: senderNum, uiId,
        title:     t(final ? 'restoreAskFinal' : 'restoreAsk', senderName, senderNum),
        subText:   t('timerText', 3, '00'),
        expireMessage: null,
        onAccept: close => acceptRestore(senderNum, senderName, stage, startDate, stageDate, close),
        onDecline: () => sendBeep(senderNum, BEEP.RESTORE_DECLINE, { ReceiverName: Player.Name }),
    });
}

function acceptRestore(senderNum, senderName, stage, startDate, stageDate, close) {
    close();
    if (!isAFCLover(senderNum)) {
        // Case B：我（丟失方）收到保有方的申請，直接 addLover
        if (!upsertLover({ memberNumber: senderNum, name: senderName, stage, startDate, stageDate })) {
            chatLocalNotice(t('loverLimit', MAX_AFC_LOVERS)); return;
        }
    }
    // 無論哪個 Case，都把資料帶回給對方
    // Case A：我（保有方）已有對方，找出我記錄的對方資料，回傳讓對方 addLover
    // Case B：我剛 addLover 完畢，回傳確認
    const myEntryForSender = getLoverEntry(senderNum);
    updateLastSeen(senderNum);
    setRestoreHold(senderNum, false);
    sendBeep(senderNum, BEEP.RESTORE_ACCEPT, {
        ReceiverName:      Player.Name,
        Stage:             myEntryForSender?.stage     ?? stage,
        StartDate:         myEntryForSender?.startDate ?? startDate,
        StageDate:         myEntryForSender?.stageDate ?? stageDate,
    });
    chatLocalNotice(t('restoreOK', senderName));
}

export function handleRestoreAccepted(fromNum, receiverName, stage, startDate, stageDate) {
    // 只認自己確實送出過恢復申請的接受回覆；無對應 pending 即忽略（防偽造）
    if (!pendingRestoreOut[fromNum]) return;
    clearRequest(pendingRestoreOut, fromNum);
    // Case A：我是丟失方，對方回傳資料，現在 addLover
    if (!isAFCLover(fromNum)) {
        const restored = upsertLover({ memberNumber: fromNum, name: receiverName,
                      stage: stage ?? STAGE.DATING,
                      startDate: startDate ?? Date.now(),
                      stageDate: stageDate ?? Date.now() });
        if (!restored) { chatLocalNotice(t('loverLimit', MAX_AFC_LOVERS)); return; }
    }
    updateLastSeen(fromNum);
    setRestoreHold(fromNum, false);
    chatLocalNotice(t('restoreOK', receiverName));
}

export async function handleRestoreDeclined(fromNum, peerName) {
    // 只認自己送出且尚未結束的申請（防偽造的拒絕刪掉資料）
    const request = pendingRestoreOut[fromNum];
    if (!request) return;
    clearRequest(pendingRestoreOut, fromNum);

    // 我是丟失方：沒有可解除的資料，只需告知
    if (!isAFCLover(fromNum)) { chatLocalNotice(t('restoreDeclined', peerName)); return; }

    if (request.final) {
        sendBeep(fromNum, BEEP.BREAKUP);   // 確保對方那邊也沒有殘留
        removeLover(fromNum);
        chatLocalNotice(t('restoreRemoved', peerName));
        return;
    }

    // 先記住「保留」：即使玩家沒作答（登出、重整），也不會再自動詢問對方
    setRestoreHold(fromNum, true);
    const account = Player;
    const choice = await chooseInAFC(t('restoreDeclinedAsk', peerName), [
        { value: 'keep',    label: t('choiceKeep') },
        { value: 'resend',  label: t('choiceResend') },
        { value: 'breakup', label: t('choiceBreakup') },
    ]);
    // 等待期間可能已登出、換帳號，或已由其他途徑恢復／解除
    if (Player !== account || !getLoverEntry(fromNum)?.restoreHold) return;

    if (choice === 'breakup') {
        initiateBreakup(fromNum, peerName);
    } else if (choice === 'resend') {
        const C = ChatRoomCharacter?.find(c => c.MemberNumber === fromNum);
        if (C) proposeRestore(C, false, true);
        else chatLocalNotice(t('restorePeerAway', peerName));
    }
}
