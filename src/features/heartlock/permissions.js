// ════════════════════════════════════════
//  HeartLock module: permissions.js
//  上鎖 / 編輯 / 解鎖 權限判斷（讀穿戴者的 OnlineSharedSettings.AFC.lockPerms）
// ════════════════════════════════════════

import { peerEntryFor, sanitizeLockPerms } from '../relationships/lover-model.js';

// 全部以穿戴者公開的 OnlineSharedSettings.AFC.lockPerms 為準；關係規則只寫在這裡。

/** 戀人規則（enableAFCLock）：AFC 拓展戀人或 BC 原生戀人。 */
function loverAllows(wearer, memberNumber) {
    if (!sanitizeLockPerms(wearer?.OnlineSharedSettings?.AFC?.lockPerms).enableAFCLock) return false;
    const n = Number(memberNumber);
    if (peerEntryFor(wearer, n)) return true;
    if (wearer.Lovership?.some(l => Number(l?.MemberNumber) === n)) return true;
    // 原生戀人是雙向關係：查詢者是自己時，也接受自己這端的 Lovership。
    return n === Number(Player.MemberNumber)
        && (Player.Lovership?.some(l => Number(l?.MemberNumber) === Number(wearer.MemberNumber)) ?? false);
}

/** 主人規則（enableOwnerLock）。 */
function ownerAllows(wearer, memberNumber) {
    return sanitizeLockPerms(wearer?.OnlineSharedSettings?.AFC?.lockPerms).enableOwnerLock
        && wearer.Ownership?.MemberNumber != null
        && Number(wearer.Ownership.MemberNumber) === Number(memberNumber);
}

const relationAllows = (wearer, memberNumber) => ownerAllows(wearer, memberNumber) || loverAllows(wearer, memberNumber);

/** 公開 API（window.Liko.AFC.canUseHeartLock）：只看戀人規則。 */
export function canUseHeartLock(ch) { return loverAllows(ch, Player.MemberNumber); }

/** 判斷 Player 是否能對 ch 上鎖。 */
export function isAllowedToLock(ch) {
    return !!ch?.MemberNumber && relationAllows(ch, Player.MemberNumber);
}

export function canEdit(wearerChar, cfg) {
    if (!wearerChar || !cfg) return false;
    if (wearerChar.IsPlayer()) return false;
    return cfg.owner === Player.MemberNumber;
}

/** 判斷 Player 是否有資格解開 C 身上的 HeartLock；掛鎖者始終可解。 */
export function isAllowedToUnlock(C, cfg) {
    if (!C || !cfg) return false;
    return Number(cfg.owner) === Number(Player.MemberNumber) || relationAllows(C, Player.MemberNumber);
}

/**
 * 穿戴者（Player）視角：memberNumber 是否為我允許施鎖／解鎖的關係。
 * 接收端用它驗證遠端鎖指令的發送者。
 */
export function isMemberAllowedByMe(memberNumber) {
    return memberNumber != null && relationAllows(Player, memberNumber);
}
