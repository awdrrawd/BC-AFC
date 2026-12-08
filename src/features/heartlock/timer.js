import { reportError } from '../../util/report.js';
import { removeLock } from './lock.js';
// ════════════════════════════════════════
//  HeartLock module: timer.js
//  計時器到期自動解鎖（可選同時移除拘束）
// ════════════════════════════════════════

import { HEARTLOCK_NAME } from './config.js';
import { state } from './state.js';
import { ensureStorage } from './storage.js';
import { parseUnlockTime } from './validate.js';
import { sendLocalizedAction } from '../../i18n/l10n.js';

export function startTimerCheck() {
    if (!state.timers.unlockCheck) state.timers.unlockCheck = setInterval(checkTimers, 60000);
}

export function checkTimers() {
    if (!ensureStorage()) return;
    const now = Date.now();
    for (const gn of Object.keys(Player.HeartLock?.padlocks ?? {})) {
        const cfg = Player.HeartLock.padlocks[gn];
        if (!cfg?.unlockTime) continue;
        // 無法解析的時間 → NaN；舊寫法 `now < NaN` 為 false，會「立刻解鎖」。改為保持上鎖（fail-closed）。
        const due = parseUnlockTime(cfg.unlockTime);
        if (due == null || now < Date.parse(due)) continue;
        try {
            if (removeLock(gn, { removeRestraint: !!cfg.removeRestraints })) {
                try { sendLocalizedAction('hl', 'timerExpired', [Player.Nickname || Player.Name, HEARTLOCK_NAME]); } catch (error) { reportError('timer: expiry notice', error); }
            }
        } catch (e) { reportError(`timer: unlock ${gn}`, e, 'error'); }
    }
}
