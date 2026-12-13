import { reportError } from '../util/report.js';
import { STAGE_COLOR } from '../core/config.js';
import { getSharedSettings } from '../core/settings.js';
import { stageLabel } from '../i18n/i18n.js';
import { injectAFCDialogs, removeAFCDialogs } from '../features/relationships/dialog.js';
import { installDialogIconStyle } from '../ui/relationships/dialog-icon.js';
import { isAFCLover } from '../features/relationships/lovers.js';

export function installRelationshipVisualHooks(registry) {
    const { hook } = registry;
    hook('ChatRoomDrawCharacterStatusIcons', 1, (args, next) => {
        const character = args[0];
        if (!character || character.IsPlayer() || !isAFCLover(character.MemberNumber)) return next(args);
        const original = Object.getOwnPropertyDescriptor(character, 'IsLoverOfPlayer');
        try {
            character.IsLoverOfPlayer = () => true;
            return next(args);
        } finally {
            if (original) Object.defineProperty(character, 'IsLoverOfPlayer', original);
            else delete character.IsLoverOfPlayer;
        }
    });

}

export function decorateFriendList() {
        const lovers = new Map();
        for (const lover of getSharedSettings()?.lovers ?? []) {
            const memberNumber = Number(lover?.memberNumber);
            if (!lovers.has(memberNumber)) lovers.set(memberNumber, lover);
        }
        const rows = document.getElementById(FriendListIDs.friendList)?.getElementsByClassName('friend-list-row') ?? [];
        for (const row of rows) {
            const member = row.querySelector('.MemberNumber');
            const relation = row.querySelector('.RelationType');
            if (!member || !relation) continue;
            const lover = lovers.get(Number(member.innerText.trim()));
            if (!lover) continue;
            const label = `♥ ${stageLabel(lover.stage)}`;
            const textNode = Array.from(relation.childNodes).find(node => node.nodeType === Node.TEXT_NODE);
            if (textNode) textNode.textContent = label;
            else relation.prepend(document.createTextNode(label));
            relation.style.color = STAGE_COLOR[lover.stage] ?? '#FFB6C1';
        }
}

// BC R134 的對話按鈕格線只在「reset」重載時依 C.Dialog 重建；之後的 Reload 只切換 hidden。
// 所以 C.Dialog 在 reset 之前就必須備妥——事後才插入會讓 data-index 與陣列錯位。
function rebuildDialogGrid() {
    try {
        if (DialogMenuMode !== 'dialog') return;
        const menu = typeof DialogMenuMapping !== 'undefined' ? DialogMenuMapping?.dialog : null;
        menu?.Reload?.(null, { reset: true })?.catch?.(error => reportError('dialog grid reload', error));
    } catch (error) { reportError('dialog grid reload', error); }
}

export function installRelationshipDialogHooks(registry) {
    const { hook } = registry;
    const inject = C => {
        try { return injectAFCDialogs(C); } catch (error) { reportError('injectAFCDialogs', error); return false; }
    };

    // ① 對話表重建（進房 / 角色刷新 / 換語言）。BC 在 CharacterBuildDialog 內只是把按鈕重載
    //   排進 Promise 佇列，這裡同步補上選項一定早於按鈕建立。
    hook('CharacterBuildDialog', 5, (args, next) => {
        const result = next(args);
        inject(args[0]);
        return result;
    });
    // ② 進入／重置對話模式：涵蓋 AFC 晚於對話表載入、換語言、從物品選單返回等情況（冪等，成本極低）。
    hook('DialogChangeMode', 5, (args, next) => {
        if (args[0] === 'dialog') inject(CurrentCharacter);
        return next(args);
    });

    installDialogIconStyle(registry);

    // 已開啟中的對話（AFC 在對話開啟後才載入）：補注入並重建格線。
    if (inject(CurrentCharacter)) rebuildDialogGrid();

    // 卸載：撤掉注入的選項，不留下指向已不存在函式的按鈕。
    registry.add(() => {
        const characters = new Set([CurrentCharacter, ...(typeof ChatRoomCharacter !== 'undefined' ? ChatRoomCharacter ?? [] : [])]);
        let changed = false;
        for (const C of characters) changed = removeAFCDialogs(C) || changed;
        if (changed) rebuildDialogGrid();
    });
}
