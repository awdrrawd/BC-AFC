import { reportError } from '../../../util/report.js';
import { CC, HEARTLOCK_NAME } from '../../../features/heartlock/config.js';
import { HEARTKEY_IMAGE } from '../../../core/assets.js';
import { th as T } from '../../../i18n/i18n.js';
import { hlEl, hlBtn } from '../helpers.js';
import { isAllowedToUnlock } from '../../../features/heartlock/permissions.js';
import { sendLocalizedAction } from '../../../i18n/l10n.js';
import { emitHeartLockEvent } from '../../../features/heartlock/events.js';

export function hlTabUnlock(el, ch, gn, cfg) {
    const canUnl = isAllowedToUnlock(ch, cfg);
    el.style.display='flex'; el.style.flexDirection='column'; el.style.alignItems='center'; el.style.gap='.6em';
    const img = hlEl('img', 'width:9em;height:9em;object-fit:contain;pointer-events:none;user-select:none;');
    img.src = HEARTKEY_IMAGE; img.draggable = false; img.onerror = ()=>{ img.style.display='none'; };
    el.appendChild(img);
    if (cfg) el.appendChild(hlEl('div',`color:${CC.text};font-size:.95em;text-align:center;user-select:none;`,
                                 `${T('unlockOwner')} ${cfg.ownerName??'?'} #${cfg.owner??'?'}`));
    el.appendChild(hlEl('p', `color:#FF9999;text-align:center;font-size:1em;user-select:none;`, T('unlockWarn1')));
    el.appendChild(hlEl('p', `color:${CC.sub};text-align:center;font-size:.9em;user-select:none;`, T('unlockWarn2')));
    if (!canUnl) { el.appendChild(hlEl('p',`color:${CC.dim};text-align:center;font-size:.95em;margin-top:.5em;user-select:none;`,T('unlockNoRight'))); return; }
    const unlockBtn  = hlBtn(T('unlockConfirm'),false,()=>{ unlockBtn.style.display='none'; confirmRow.style.display='flex'; },`background:${CC.danger};border-color:#FF4444;font-size:1.1em;padding:.5em 2em;`);
    const confirmRow = hlEl('div', 'display:none;gap:.6em;');
    // 解鎖沒有生效時（拋錯 / 權限或鎖已變更 / 呼叫後仍上鎖）在面板顯示原因，不讓按鈕看起來沒反應。
    const failEl = hlEl('p', `color:#FF9999;text-align:center;font-size:.95em;user-select:none;display:none;`, T('unlockFailed'));
    const fail = () => { failEl.style.display = ''; };
    const yesBtn = hlBtn(T('unlockConfirm'),false,()=>{
        failEl.style.display = 'none';
        try {
            const item = InventoryGet?.(ch, gn);
            if (!isAllowedToUnlock(ch, cfg) || (cfg.lockId && item?.Property?.HeartLockId !== cfg.lockId)) { fail(); return; }
            InventoryUnlock?.(ch, gn);
            if (item?.Property?.LockedBy) { fail(); return; }
            ChatRoomCharacterUpdate?.(ch);
            try { sendLocalizedAction('hl','unlockDone',[Player.Nickname||Player.Name, ch.Nickname||ch.Name, HEARTLOCK_NAME]); } catch (error) { reportError('unlock: notice', error); }
            emitHeartLockEvent('panel-close'); DialogFocusItem=null;
        } catch (error) { reportError('unlock: confirm', error, 'error'); fail(); }
    },`background:${CC.danger};border-color:#FF4444;font-size:1.05em;padding:.5em 1.5em;`);
    const noBtn = hlBtn(T('unlockCancel'),false,()=>{ confirmRow.style.display='none'; unlockBtn.style.display=''; },'font-size:1.05em;padding:.5em 1.5em;');
    confirmRow.appendChild(yesBtn); confirmRow.appendChild(noBtn);
    el.appendChild(unlockBtn); el.appendChild(confirmRow); el.appendChild(failEl);
}
