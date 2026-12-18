import { reportError } from '../../util/report.js';
import { isProtectionPaused, recordProtectionConflict } from './protection.js';
import { isMemberAllowedByMe } from './permissions.js';
// ════════════════════════════════════════
//  HeartLock module: lock.js
//  Asset 建立、上鎖轉換、外觀復原、防作弊 integrity、移除 / 清除
// ════════════════════════════════════════

import { HEARTLOCK_NAME, HSLOCK_NAME } from './config.js';
import { restoreHeartLockMarkers } from '../../compat/r132-heartlock.js';
import { restoreSnapshotCraft } from './craft.js';
import { snapshotItem, restoreSnapshotProperty, restoreSnapshotLock, upgradeSnapshotLock } from './snapshot.js';
import { state, _pendingRestore, _restoreFailures, MAX_RESTORE_ATTEMPTS, isRestoreSuspended } from './state.js';
import { log, clone } from './util.js';
import { sendLocalizedAction } from '../../i18n/l10n.js';
import { th } from '../../i18n/i18n.js';
import { chatLocalNotice } from '../../util/util.js';
import {
    ensureStorage, getOrCreateConfig, deleteConfig, saveAndSync, isRemovedLock,
} from './storage.js';
import { rebaselineCurseIfNeeded } from '../../compat/bcx-heartlock.js';
import { onHeartLockEvent } from './events.js';

// BC-R135-COMPAT: R135（#7048）起，裝備中的 Item 是 Proxy，對 Asset / Color / Difficulty / Property
// 賦 null 或 undefined 會丟 TypeError。解鎖後只剩空殼的 Property 改成 `{}`（BC 自己也以 `{}` 表示沒有額外屬性），
// 不再設成 undefined。
function resetEmptyProperty(item) {
    const keys = Object.keys(item.Property);
    if (keys.length === 1 && keys[0] === 'Effect' && !item.Property.Effect?.length) item.Property = {};
}

// ── 解鎖輔助（直接操作 Property，繞過 InventoryUnlock hook 干擾）──
/** 解除自己身上指定部位的心鎖。回傳是否確實解了一個心鎖。 */
function _unlockSelfItem(gn, removeRestraint = false) {
    const item = InventoryGet?.(Player, gn);
    let unlocked = false;
    if (item?.Property) {
        const isHL = item.Property.Name === HEARTLOCK_NAME
            || (item.Property.LockedBy === HSLOCK_NAME && item.Property.HeartLockId);
        if (isHL) {
            if (typeof ValidationDeleteLock === 'function') ValidationDeleteLock(item.Property, false);
            delete item.Property.Name;
            delete item.Property.HeartLockId;
            resetEmptyProperty(item);
            unlocked = true;
        }
    }
    if (item && removeRestraint) {
        try { state.operations.timerUnlocking = true; InventoryRemove?.(Player, gn, false); }
        finally { state.operations.timerUnlocking = false; }
    }
    return unlocked;
}

/** 移除自己身上指定部位的心鎖並刪除其設定。
 *  暫停復原，確認解鎖成功，再刪除持久資料並刷新外觀。 */
export function removeLock(groupName, { removeRestraint = false } = {}) {
    if (!groupName || !ensureStorage()) return false;
    state.operations.unlocking = true;   // 抑制 integrity 還原（雙保險）
    try {
        const cfg = Player.HeartLock.padlocks[groupName];
        const item = InventoryGet?.(Player, groupName);
        if (cfg?.lockId && item?.Property?.HeartLockId && item.Property.HeartLockId !== cfg.lockId) return false;
        _unlockSelfItem(groupName, removeRestraint);
        if (item?.Property?.LockedBy) return false;
        deleteConfig(groupName, cfg?.lockId);
        try { CharacterRefresh?.(Player, false); ChatRoomCharacterUpdate?.(Player); } catch (error) { reportError('lock: refresh appearance', error); }
    } finally { state.operations.unlocking = false; }
    return true;
}

/** 清除自己身上所有心鎖與其設定（防作弊 integrity 不會還原）。回傳清除數量。
 *  每個部位確認移除成功後才清理持久資料。 */
export function clearAllLocks({ removeRestraints = false } = {}) {
    if (!ensureStorage()) return 0;
    state.operations.unlocking = true;
    let count = 0;
    try {
        const groups = new Set([...Object.keys(Player.HeartLock.padlocks ?? {}),
            ...Object.keys(Player.HeartLock.declinedRecovery ?? {})]);
        for (const gn of groups) {
            const item = InventoryGet?.(Player, gn);
            const unlocked = _unlockSelfItem(gn, removeRestraints);
            if (!item?.Property?.LockedBy) { deleteConfig(gn); if (unlocked) count++; }
        }
        try { CharacterRefresh?.(Player, false); ChatRoomCharacterUpdate?.(Player); } catch (error) { reportError('lock: refresh appearance', error); }
    } finally { state.operations.unlocking = false; }
    log(`clearAllLocks: cleared ${count} lock(s)`);
    return count;
}

// ── Asset 建立 ──
export function createHeartLockAsset() {
    if (state.lifecycle.assetCreated) return true;
    if (!window.AssetFemale3DCG || !window.AssetGroupGet || !window.AssetAdd || !window.InventoryAdd) return false;
    const itemMiscDef = AssetFemale3DCG.find(g => g.Group === 'ItemMisc');
    if (!itemMiscDef) return false;
    if (itemMiscDef.Asset?.find(a => a.Name === HEARTLOCK_NAME)) { state.lifecycle.assetCreated = true; return true; }
    const group = AssetGroupGet?.('Female3DCG', 'ItemMisc');
    if (!group) { console.error('🐈‍⬛ [HeartLock] ItemMisc group not ready, will retry.'); return false; }
    const def = { AllowType: ['LockPickSeed'], Effect: [], Extended: true, IsLock: true, Name: HEARTLOCK_NAME, PickDifficulty: 20, Time: 10, Value: 70, Wear: false };
    try {
        itemMiscDef.Asset.push(def);
        // R128: AssetAdd(Group, AssetDef, ExtendedConfig, GroupDef)
        AssetAdd(group, def, null, itemMiscDef);
        if (Player?.Inventory && !Player.Inventory.some(i => i.Asset?.Name === HEARTLOCK_NAME))
            InventoryAdd(Player, HEARTLOCK_NAME, 'ItemMisc');
        state.lifecycle.assetCreated = true;
        return true;
    } catch (e) { console.error('🐈‍⬛ [HeartLock] Asset creation failed', e); return false; }
}

// ── 上鎖轉換 ──
/** 把剛上好的 HSLOCK 轉成心鎖並把設定交給穿戴者。
 *  回傳設定是否確實交付（自己身上：已存檔；他人身上：HeartLockApply 已送出）。
 *  鎖本身已由 BC 套用，交付失敗時仍會同步物品，但會提示掛鎖者設定可能未生效。 */
export function convertToHeartLock(character, item, groupName, settings = {}) {
    if (!item?.Property || item.Property.LockedBy !== HSLOCK_NAME || !groupName) return false;
    item.Property.Name = HEARTLOCK_NAME;
    item.Property.LockPickSeed = '8,3,5,10,4,2,6,7,1,9,0,11';
    if (character?.Ownership?.MemberNumber != null && item.Property.LockMemberNumber == null)
        item.Property.LockMemberNumber = character.Ownership.MemberNumber;
    const lockId = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
    const assetName = item.Asset?.Name ?? null;
    item.Property.HeartLockId = lockId;
    const now = new Date().toISOString();
    let delivered = false;
    if (character.IsPlayer()) {
        const cfg = getOrCreateConfig(groupName);
        if (cfg) { cfg.owner = Player.MemberNumber; cfg.ownerName = Player.Nickname || Player.Name; cfg.lockedAt = now; cfg.lockTs = Date.now(); cfg.assetName = assetName; cfg.lockId = lockId; Object.assign(cfg, settings); cfg._fullSnapshot = snapshotItem(item, groupName); delivered = saveAndSync(); }
    } else {
        try {
            ServerSend('ChatRoomChat', { Type: 'Hidden', Content: 'HeartLockApply', Target: character.MemberNumber, Dictionary: [{ Tag: 'HeartLockApply', Target: character.MemberNumber, Group: groupName, Owner: Player.MemberNumber, OwnerName: Player.Nickname || Player.Name, LockedAt: now, AssetName: assetName, LockId: lockId, Snapshot: snapshotItem(item, groupName), Settings: settings }] });
            delivered = true;
        } catch (error) {
            reportError('lock: send HeartLockApply', error, 'error');
            try { chatLocalNotice(th('applySendFailed', character.Nickname || character.Name)); } catch (noticeError) { reportError('lock: applySendFailed notice', noticeError); }
        }
    }
    try { if (typeof ChatRoomCharacterItemUpdate === 'function' && groupName) ChatRoomCharacterItemUpdate(character, groupName); } catch (error) { reportError('lock: item update', error); }
    return delivered;
}

export function reapplyFromAppearance() {
    if (state.operations.recoveryPending || state.operations.unlocking || isProtectionPaused()) return;
    if (!ensureStorage()) return;
    restoreHeartLockMarkers(Player);
    const padlocks = Player.HeartLock.padlocks;
    let changed = false;
    Player.Appearance?.forEach(item => {
        if (!item?.Property) return;
        if (item.Property.LockedBy !== HSLOCK_NAME) return;
        // 只處理確實由心鎖系統加的鎖（有 HeartLockId 或 Name=HEARTLOCK_NAME）
        const isHeartLock = item.Property.Name === HEARTLOCK_NAME || !!item.Property.HeartLockId;
        if (!isHeartLock) return;
        const gn = item.Asset?.Group?.Name;
        if (!gn || isRemovedLock(gn, item.Property.HeartLockId)) return;
        const existing = padlocks[gn];
        if (existing) {
            if (existing.awaitingSnapshot && existing.lockId === item.Property.HeartLockId
                && existing.assetName === item.Asset.Name && Number(existing.owner) === Number(item.Property.LockMemberNumber)) {
                existing._fullSnapshot = snapshotItem(item, gn);
                delete existing.awaitingSnapshot;
                changed = true;
            }
            return;
        }
        // owner 一律取身上物品的 LockMemberNumber；缺失(極舊鎖)則跳過，
        // 絕不把自己預設成 owner（否則原戀人會被鎖在外、無法編輯）。
        const ownerNum = item.Property.LockMemberNumber;
        if (ownerNum == null) { log('reapply: skip', gn, '— missing LockMemberNumber, refuse to self-own'); return; }
        changed = true;
        padlocks[gn] = {
            owner: ownerNum,
            ownerName: item.Property.LockMemberName ?? '',
            lockedAt: new Date().toISOString(),
            lockTs: Date.now(),
            note: '', unlockTime: null, vibe: 'off', orgasmMode: 'normal',
            assetName: item.Asset?.Name ?? null,
            lockId: item.Property.HeartLockId ?? null,
            _fullSnapshot: snapshotItem(item, gn),
        };
    });
    if (changed) saveAndSync();
}

/** 舊鎖回填：身上有鎖物品但設定缺 _fullSnapshot/craft/assetName/lockId → 從當前物品補齊。
 *  於登入對帳時呼叫一次，讓舊鎖日後也能完整還原「原物品+craft+鎖」。 */
export function backfillSnapshots() {
    if (!ensureStorage()) return;
    const padlocks = Player.HeartLock.padlocks ?? {};
    let changed = false;
    for (const gn of Object.keys(padlocks)) {
        const cfg = padlocks[gn];
        if (!cfg) continue;
        const item = InventoryGet?.(Player, gn);
        if (!item?.Property) continue;
        const isHL = item.Property.Name === HEARTLOCK_NAME || !!item.Property.HeartLockId;
        if (!isHL) continue;
        if ((cfg.assetName && cfg.assetName !== item.Asset?.Name)
            || (cfg.lockId && cfg.lockId !== item.Property.HeartLockId)
            || Number(cfg.owner) !== Number(item.Property.LockMemberNumber)) continue;
        const snap = cfg._fullSnapshot;
        if (!snap?.assetName) {
            cfg._fullSnapshot = snapshotItem(item, gn);
            changed = true;
        } else if (snap.assetName === item.Asset.Name && snap.groupName === gn) {
            // Upgrade old snapshots in place: never erase saved Craft with damaged live data.
            if (item.Craft && !snap.craft) { snap.craft = clone(item.Craft); changed = true; }
            if (!snap.property) { snap.property = clone(item.Property); changed = true; }
            if (upgradeSnapshotLock(snap, item)) changed = true;
        }
        if (cfg.assetName == null && item.Asset?.Name) { cfg.assetName = item.Asset.Name; changed = true; }
        if (cfg.lockId == null && item.Property.HeartLockId) { cfg.lockId = item.Property.HeartLockId; changed = true; }
        if (cfg.lockTs == null) { cfg.lockTs = Date.now(); changed = true; }
    }
    if (changed) saveAndSync();
}

onHeartLockEvent('storage-recovery-approved', () => {
    for (const [group, cfg] of Object.entries(Player.HeartLock?.padlocks ?? {})) {
        const item = InventoryGet?.(Player, group);
        if (item?.Property?.LockedBy === HSLOCK_NAME && item.Property.HeartLockId === cfg.lockId) continue;
        // 公開備份沒有完整服裝快照時，不刪除或替換現有的不同道具。
        if (item && cfg.assetName !== item.Asset?.Name && !cfg._fullSnapshot) {
            _markPendingRestore(group);
            continue;
        }
        restoreLockFromConfig(group, cfg);
    }
});
onHeartLockEvent('storage-restored', reapplyFromAppearance);
onHeartLockEvent('storage-backfill', backfillSnapshots);

// 相依物件尚未載入而無法復原 → 暫掛該部位，發一次性提示，停止定時重試
function _markPendingRestore(gn) {
    if (!_pendingRestore.has(gn)) {
        _pendingRestore.add(gn);
        try {
            const nick = Player.Nickname || Player.Name;
            sendLocalizedAction('hl', 'pendingRestore', [nick, HEARTLOCK_NAME]);
        } catch (error) { reportError('lock: pendingRestore notice', error); }
        log('restore: pending (dependent asset not loaded) for', gn);
    }
}

// 「上鎖動作本身失敗」：有限次重試（由 checkLockIntegrity 週期觸發），達上限後停止並提示穿戴者一次。
// 不走 _pendingRestore —— 那代表「相依物件未載入」，提示內容與處置都不同。
function _recordRestoreFailure(gn, error) {
    const count = (_restoreFailures.get(gn) ?? 0) + 1;
    _restoreFailures.set(gn, count);
    reportError(`lock: InventoryLock ${gn} (${count}/${MAX_RESTORE_ATTEMPTS})`, error, 'error');
    if (count === MAX_RESTORE_ATTEMPTS) {
        try { chatLocalNotice(th('restoreFailed', gn, HEARTLOCK_NAME)); } catch (noticeError) { reportError('lock: restoreFailed notice', noticeError); }
    }
    return 'failed';
}

// 回傳：'ok' 成功復原 / 'pending' 相依物件未載入暫掛 / 'failed' 上鎖動作拋錯（有限次重試）/ 'skip' 不需處理
export function restoreLockFromConfig(gn, cfg, updateUI = true) {
    if (state.operations.recoveryPending || cfg.awaitingSnapshot || isProtectionPaused()) return 'skip';
    let item = InventoryGet?.(Player, gn);
    const swapped = item && cfg.assetName && item.Asset?.Name !== cfg.assetName;
    const restoreEquipment = !item || swapped || item.Property?.LockedBy !== HSLOCK_NAME
        || (cfg.lockId && item.Property?.HeartLockId !== cfg.lockId);
    if (!item || swapped) {
        const snap = cfg._fullSnapshot;
        if (!snap?.assetName || snap.groupName !== gn
            || (cfg.assetName && snap.assetName !== cfg.assetName)
            || !AssetGet?.(Player.AssetFamily, gn, snap.assetName)) {
            _markPendingRestore(gn);
            return 'pending';
        }
        if (swapped) {
            try { state.operations.restoring = true; InventoryRemove?.(Player, gn, false); }
            finally { state.operations.restoring = false; }
            item = null;
        }
    }
    if (!item) {
        const snap = cfg._fullSnapshot;
        if (!snap?.assetName) { _markPendingRestore(gn); return 'pending'; }
        try {
            const asset = AssetGet?.(Player.AssetFamily, gn, snap.assetName);
            if (!asset) { _markPendingRestore(gn); return 'pending'; }   // Echo 等自訂物件尚未註冊
            state.operations.restoring = true;
            item = InventoryWear?.(Player, snap.assetName, gn, snap.color, 0, Player.MemberNumber, null, false);
            state.operations.restoring = false;
            if (!item) item = InventoryGet?.(Player, gn);
            if (!item) { _markPendingRestore(gn); return 'pending'; }
        } catch (e) { state.operations.restoring = false; reportError(`lock: restore ${gn}`, e, 'error'); return 'skip'; }
    }
    // 到此 item 的 asset 應與 cfg 相符（原本相符，或已由 snapshot 重穿）
    if (cfg.assetName && item.Asset?.Name !== cfg.assetName) return 'skip';
    const snapshot = cfg._fullSnapshot;
    if (restoreEquipment && snapshot?.assetName === item.Asset.Name && snapshot.groupName === gn) {
        restoreSnapshotProperty(item, snapshot);
        if (snapshot.color != null) item.Color = clone(snapshot.color);
        if (Number.isFinite(snapshot.difficulty)) item.Difficulty = snapshot.difficulty;
        // A complete protected-item snapshot also replaces the craft of a freshly
        // equipped same-asset substitute; intact locks keep their current settings.
        if (snapshot.property) delete item.Craft;
    }
    restoreSnapshotCraft(item, cfg._fullSnapshot);
    const hsAsset = AssetGet?.('Female3DCG', 'ItemMisc', HSLOCK_NAME);
    if (hsAsset) {
        try { InventoryLock?.(Player, item, { Asset: hsAsset }, cfg.owner, false); }
        catch (error) { return _recordRestoreFailure(gn, error); }
    }
    if (item.Property?.LockedBy !== HSLOCK_NAME) { _markPendingRestore(gn); return 'pending'; }
    if (restoreEquipment) restoreSnapshotLock(item, snapshot, cfg);
    if (!item.Property) item.Property = {};
    // R132 InventoryLock resolves numeric owners through the room character list;
    // the saved owner can be offline during login recovery.
    item.Property.LockMemberNumber = Number(cfg.owner);
    if (typeof cfg.ownerName === 'string') item.Property.LockMemberName = cfg.ownerName;
    item.Property.Name = HEARTLOCK_NAME;
    item.Property.LockPickSeed = '8,3,5,10,4,2,6,7,1,9,0,11';
    item.Property.ExclusiveUnlock = true;
    if (cfg.lockId) item.Property.HeartLockId = cfg.lockId;
    try { ValidationSanitizeProperties?.(Player, item); ValidationSanitizeLock?.(Player, item); } catch (error) { reportError('lock: sanitize restored item', error); }
    _pendingRestore.delete(gn);   // 復原成功 → 解除暫掛
    _restoreFailures.delete(gn);
    // 該部位同時有 BCX 屬性詛咒時 → 重新蓋章其基準，避免 BCX 判為改動而洗版
    try { rebaselineCurseIfNeeded(gn); } catch (error) { reportError('lock: BCX rebaseline', error); }
    if (updateUI) {
        try { CharacterRefresh?.(Player, false); ChatRoomCharacterUpdate?.(Player); } catch (error) { reportError('lock: refresh appearance', error); }
    }
    return 'ok';
}

/** 清除解鎖後殘留的自訂 Property 欄位（Name / HeartLockId）；若只剩空 Effect 則整個清掉。
 *  供 InventoryUnlock hook 與解鎖分頁共用（原先在兩處各有一份，已合併）。*/
export function cleanHeartLockProperty(C, itemOrGrp) {
    try {
        const item = (itemOrGrp && typeof itemOrGrp === 'object')
        ? itemOrGrp
        : InventoryGet?.(C, typeof itemOrGrp === 'string' ? itemOrGrp : null);
        if (!item?.Property || item.Property.LockedBy) return;
        if (item.Property.Name === HEARTLOCK_NAME) delete item.Property.Name;
        if (item.Property.HeartLockId !== undefined) delete item.Property.HeartLockId;
        resetEmptyProperty(item);
    } catch (error) { reportError('lock: clean property', error); }
}

export function checkLockIntegrity() {
    if (state.operations.recoveryPending || isProtectionPaused()) return;
    if (!ensureStorage()) return;
    if (state.operations.unlocking) return;
    const padlocks = Player.HeartLock?.padlocks ?? {};
    const hasConflict = Object.entries(padlocks).some(([gn, cfg]) => {
        if (cfg.awaitingSnapshot || isRestoreSuspended(gn)) return false;
        const item = InventoryGet?.(Player, gn);
        return !item || (cfg.assetName && item.Asset?.Name !== cfg.assetName)
            || item.Property?.LockedBy !== HSLOCK_NAME || item.Property?.Name !== HEARTLOCK_NAME
            || (cfg.lockId && item.Property?.HeartLockId !== cfg.lockId);
    });
    if (hasConflict && !recordProtectionConflict()) return;
    for (const gn of Object.keys(padlocks)) {
        const cfg = padlocks[gn];
        if (!cfg || cfg.awaitingSnapshot) continue;
        const item = InventoryGet?.(Player, gn);
        if (!item) {
            if (!isRestoreSuspended(gn)) restoreLockFromConfig(gn, cfg);
            continue;
        }
        // asset 被替換也算違規（交由 restoreLockFromConfig 移除入侵物品並重穿原物品）
        const badAsset    = cfg.assetName && item.Asset?.Name !== cfg.assetName;
        const badLockedBy = item.Property?.LockedBy !== HSLOCK_NAME;
        const badName     = item.Property?.Name     !== HEARTLOCK_NAME;
        const badLockId   = cfg.lockId && item.Property?.HeartLockId !== cfg.lockId;
        if (badAsset || badLockedBy || badName || badLockId) {
            if (!isRestoreSuspended(gn)) restoreLockFromConfig(gn, cfg);
        }
        else if (cfg.lockId && Number(cfg.owner) === Number(item.Property?.LockMemberNumber)
            && restoreSnapshotCraft(item, cfg._fullSnapshot)) {
            // Repair metadata lost by an earlier restore without re-locking the item.
            try { rebaselineCurseIfNeeded(gn); } catch (error) { reportError('lock: BCX rebaseline', error); }
            try { CharacterRefresh?.(Player, false); ChatRoomCharacterUpdate?.(Player); } catch (error) { reportError('lock: refresh appearance', error); }
        }
    }
    cleanupFakeLocks();
}

/** 掃描身上外觀，處理「看起來是心鎖但其實沒真的鎖住」的假鎖（例：BCX 依基準重建物品，
 *  基準帶有我們的 Name/HeartLockId 卻無法帶 LockedBy → 有鎖的樣子但沒真鎖）。
 *  依使用者原則：有設定(該鎖) → 還原成真鎖；無設定(不該有鎖) → 抹掉假貼圖。 */
export function cleanupFakeLocks() {
    if (!ensureStorage()) return;
    if (state.operations.unlocking || state.operations.restoring || isProtectionPaused()) return;
    const padlocks = Player.HeartLock?.padlocks ?? {};
    let changed = false;
    (Player.Appearance ?? []).forEach(item => {
        if (!item?.Property) return;
        const looksHeart = item.Property.Name === HEARTLOCK_NAME || !!item.Property.HeartLockId;
        if (!looksHeart) return;
        // 真的鎖著 → 非假鎖，交由 config 端（checkLockIntegrity/sync）處理
        if (item.Property.LockedBy === HSLOCK_NAME) return;
        const gn = item.Asset?.Group?.Name;
        if (!gn || isRestoreSuspended(gn)) return;
        const cfg = padlocks[gn];
        if (cfg) {
            // 有設定 → 應該是鎖著的 → 還原成真鎖
            if (restoreLockFromConfig(gn, cfg) === 'ok') changed = true;
        } else {
            // 無設定 → 本來就不該有鎖 → 抹掉假貼圖（Name/HeartLockId）
            cleanHeartLockProperty(Player, item);
            // 若該部位仍有 BCX 屬性詛咒，重蓋章基準使其不再含 Name，避免下次又被加回
            try { rebaselineCurseIfNeeded(gn); } catch (error) { reportError('lock: BCX rebaseline', error); }
            changed = true;
            log('cleanupFakeLocks: stripped fake heart lock on', gn);
        }
    });
    if (changed) { try { CharacterRefresh?.(Player, false); ChatRoomCharacterUpdate?.(Player); } catch (error) { reportError('lock: refresh appearance', error); } }
}

// Full-character and individual-item events share one sliding conflict window.
export function reconcileProtection(sourceMember, group) {
    if (!ensureStorage() || state.operations.recoveryPending || state.operations.unlocking) return;
    const broken = [];
    for (const [gn, cfg] of Object.entries(Player.HeartLock.padlocks ?? {})) {
        if ((group && gn !== group) || cfg.awaitingSnapshot || isRestoreSuspended(gn)) continue;
        const item = InventoryGet?.(Player, gn);
        const intact = item?.Property?.LockedBy === HSLOCK_NAME && item.Property.Name === HEARTLOCK_NAME
            && (!cfg.assetName || item.Asset.Name === cfg.assetName)
            && (!cfg.lockId || item.Property.HeartLockId === cfg.lockId);
        if (intact) {
            if (sourceMember != null && (Number(sourceMember) === Number(cfg.owner) || isMemberAllowedByMe(sourceMember))) {
                cfg._fullSnapshot = snapshotItem(item, gn);
                saveAndSync();
            }
            continue;
        }
        if (sourceMember != null && (Number(sourceMember) === Number(cfg.owner) || isMemberAllowedByMe(sourceMember))) {
            deleteConfig(gn, cfg.lockId);
        } else broken.push([gn, cfg]);
    }
    if (!broken.length || !recordProtectionConflict()) return;
    for (const [gn, cfg] of broken) restoreLockFromConfig(gn, cfg, !(state.panel.noteEditing && gn === state.panel.groupName));
}
