import { reportError } from '../util/report.js';
import { BEEP } from './config.js';
import { getSharedSettings, initializeSharedSettings, saveSharedSettings, defaultPrivate } from './settings.js';
import { sendBeep } from '../net/beep.js';
import { t } from '../i18n/i18n.js';
import { toast } from '../util/toast.js';
import { chatLocalNotice } from '../util/util.js';
import { clearAllLocks } from '../features/heartlock/lock.js';

// 原廠設定：解除所有戀人關係、破壞所有戀人鎖、重置設定。不可逆，僅由 UI 確認後呼叫。
// 每一步獨立執行並記錄成敗：某一步失敗不會讓後面的步驟靜默中斷，結束時依結果提示。
// 回傳是否全部成功。
export function factoryReset() {
    const failed = [];
    const step = (name, fn) => {
        try { fn(); } catch (error) { failed.push(name); reportError(`factoryReset: ${name}`, error, 'error'); }
    };

    const lovers = (getSharedSettings()?.lovers ?? []).slice();
    // 1) 通知所有戀人解除關係（BREAKUP 讓對方也移除）；逐一嘗試，任一失敗只記一次
    step('notify-lovers', () => {
        let failure = null;
        for (const l of lovers) {
            try { sendBeep(l.memberNumber, BEEP.BREAKUP); } catch (error) { failure ??= error; reportError('factoryReset: breakup beep', error); }
        }
        if (failure) throw failure;
    });
    // 2) 破壞所有戀人鎖（HeartLock，bundle 內直接呼叫）
    step('clear-locks', () => { clearAllLocks(); });
    // 3) 重置 AFC 私人 / 共享設定為預設
    step('reset-data', () => {
        delete Player.OnlineSharedSettings.AFC;
        delete Player.ExtensionSettings.AFC_Data;
        // BC 的 ServerPlayerExtensionSettingsSync 遇到 undefined 會拋錯，清除要寫 null。
        if (Player.ExtensionSettings.AFC_LoverBackup != null) {
            Player.ExtensionSettings.AFC_LoverBackup = null;
            ServerPlayerExtensionSettingsSync('AFC_LoverBackup');
        }
        Player.ExtensionSettings.AFC = JSON.stringify(defaultPrivate());
    });
    // 4) 重建預設並同步
    step('rebuild', () => {
        // getSharedSettings 是純讀取，不會重建；重建走登入初始化的同一個入口（會同步 AFC_Data）。
        initializeSharedSettings();
        saveSharedSettings();
    });
    // AFC 只同步自己的鍵；共享設定維持原本的 AccountUpdate。
    step('sync-private', () => { if (typeof ServerPlayerExtensionSettingsSync === 'function') ServerPlayerExtensionSettingsSync('AFC'); });
    step('sync-shared', () => { ServerAccountUpdate?.QueueData?.({ OnlineSharedSettings: Player.OnlineSharedSettings }, true); });

    if (failed.length) {
        console.error(`🐈‍⬛ [AFC] ❌ 原廠設定未完全完成，失敗步驟：${failed.join(', ')}`);
        step('notify', () => toast(t('factoryFailed', failed.join(', ')), 10000, "#e53935"));
        return false;
    }
    console.warn("🐈‍⬛ [AFC] ⚠️ 已執行原廠設定（戀人關係解除、所有戀人鎖破壞、設定重置）");
    try { toast(t('factoryDone'), 8000, "#e53935"); } catch (error) { reportError('factoryReset: toast', error); }
    try { chatLocalNotice(t('factoryDone')); } catch (error) { reportError('factoryReset: chat notice', error); }
    return true;
}
