import { reportError } from '../util/report.js';
import { STAGE_COLOR } from '../core/config.js';
import { getSharedSettings } from '../core/settings.js';
import { stageLabel } from '../i18n/i18n.js';
import { injectAFCDialogs } from '../features/relationships/dialog.js';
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
        const containerId = (typeof FriendListIDs !== 'undefined' ? FriendListIDs.friendList : undefined)
            ?? 'FriendListContent';
        const rows = document.getElementById(containerId)?.getElementsByClassName('friend-list-row') ?? [];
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

export function installRelationshipDialogHooks(registry) {
    // R134 的聊天室畫面由 ChatRoomViews 以載入時的函式參照呼叫，hook 全域的
    // ChatRoomCharacterViewDraw / ChatRoomMenuDraw 都不會被觸發，因此改為定時注入。
    const injectDialogs = () => {
        try { if (CurrentCharacter) injectAFCDialogs(CurrentCharacter); } catch (error) { reportError('injectAFCDialogs', error); }
    };
    registry.interval(injectDialogs, 1000);
}
