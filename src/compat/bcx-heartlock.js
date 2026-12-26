// ════════════════════════════════════════
//  HeartLock module: bcx-compat.js
//  與 BCX 詛咒共存：上鎖/還原後重新蓋章 BCX 的 curse 基準,
//  避免我們鎖多加的 Property(Name / HeartLockId / ExclusiveUnlock)
//  被 BCX curseTick 判為改動而反覆還原並洗版。
//  普通 BC 鎖只加 LockedBy / LockMemberNumber(皆在 BCX 忽略清單),故無此問題。
//
//  ⚠️ 刻意行為，請勿移除：
//  這裡會呼叫外部插件 BCX 並更新它的詛咒基準，目的只是讓心形鎖能與詛咒共存，
//  不是由 AFC 接管 BCX 的功能。拿掉後，被屬性詛咒的部位上鎖會一直被還原並洗版。
//  只處理自己（'Player'）身上、且確實有屬性詛咒的部位。
// ════════════════════════════════════════

import { reportError } from '../util/report.js';
import { MOD_NAME } from '../core/config.js';
import { log } from '../features/heartlock/util.js';

let _api = null;

// 取得 BCX 對外 ModAPI(這是 BCX 提供的介面，不是 AFC 的 API；
// 傳入的名稱是 AFC 向 bcModSdk 註冊的 MOD_NAME，用來向 BCX 表明身分)。
// 無 BCX / 尚未載入 → 回傳 null(所有呼叫皆 no-op,不影響無 BCX 使用者)。
function getBcxApi() {
    if (_api) return _api;
    // 每次都重試(BCX 可能較晚載入),但失敗時不噴錯。
    try {
        const api = window.bcx?.getModApi?.(MOD_NAME);
        if (api) _api = api;
        return _api;
    } catch (error) { reportError('BCX getModApi', error); return null; }
}

/** 該部位是否有「會強制屬性」的 BCX 詛咒(curseProperty=true 才會洗版)。 */
export function bcxCursePropertyActive(groupName) {
    if (!groupName) return false;
    const api = getBcxApi();
    if (!api?.getCurseInfo) return false;
    try {
        const info = api.getCurseInfo(groupName);
        return !!(info && info.active && info.curseProperty);
    } catch (error) { reportError('BCX getCurseInfo', error); return false; }
}

/**
 * 重新蓋章 BCX 對該部位的 curse 基準,使基準包含我們當前(已上鎖)的 Property。
 * 只在該部位確有「屬性詛咒」時呼叫;target 為自己(Player)→ 自我權限。
 * BCX ConditionsSetCondition 對既有 condition 只替換 .data,
 * 保留 active/timer/timerRemove/requirements/addedBy,不會清掉對方詛咒的條件。
 */
export function rebaselineCurseIfNeeded(groupName) {
    if (!bcxCursePropertyActive(groupName)) return;
    const api = getBcxApi();
    if (!api?.sendQuery) return;
    try {
        Promise.resolve(
            api.sendQuery('curseItem', { Group: groupName, curseProperties: true }, 'Player'),
        ).then(
            () => log('bcx: rebaselined curse for', groupName),
            error => reportError('BCX curseItem', error),
        );
    } catch (error) { reportError('BCX curseItem', error); }
}
