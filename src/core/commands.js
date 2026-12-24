// ════════════════════════════════════════
//  AFC module: commands.js
//  /afc-* 診斷與操作指令
// ════════════════════════════════════════

import { isInitialized } from './state.js';
import { isOnline } from '../net/online.js';
import { getSharedSettings } from './settings.js';
import { t } from '../i18n/i18n.js';
import { waitFor, daysSince, formatDuration, chatLocalNotice } from '../util/util.js';
import { isAFCLover } from '../features/relationships/lovers.js';
import { initiateBreakup } from '../features/relationships/breakup.js';
import { proposeToCharacter } from '../features/relationships/propose.js';
import { subscribeChatRoomMessage } from '../hooks/chat-message-channel.js';
import { isDebug } from '../util/debug.js';

export async function setupCommands(registry) {
    await waitFor(() => !!window.Commands);
    const definitions = [
        {
            Tag: "afc-debug-hidden",
            Description: "診斷：下一條 Hidden 訊息的欄位結構",
            Action: () => {
                const unregister = subscribeChatRoomMessage((data) => {
                    if (data?.Type !== 'Hidden') return;
                    chatLocalNotice(`Hidden 欄位: ${Object.keys(data).join(', ')}`);
                    chatLocalNotice(`Sender=${data.Sender}, SenderMemberNumber=${data.SenderMemberNumber}, Content=${data.Content}`);
                    unregister();
                });
                chatLocalNotice('等待下一條 Hidden 訊息...');
            }
        },
        {
            Tag: "afc-propose",
            Description: "[MemberNumber] 向指定玩家提出拓展戀人申請",
            Action: (text) => {
                const num = parseInt(text.trim().split(/\s+/)[0]);
                if (isNaN(num)) { chatLocalNotice("用法：/afc-propose [MemberNumber]"); return; }
                const C = ChatRoomCharacter?.find(c => c.MemberNumber === num);
                if (!C) { chatLocalNotice("找不到該玩家，確認對方在同一房間"); return; }
                proposeToCharacter(C);
            }
        },
        {
            Tag: "afc-status",
            Description: "顯示目前 AFC 插件狀態與戀人列表",
            Action: () => {
                const lovers = getSharedSettings()?.lovers ?? [];
                chatLocalNotice(`已初始化=${isInitialized} | 戀人=${lovers.length} | 線上=${lovers.filter(l => isOnline(l.memberNumber)).length}`);
                for (const l of lovers)
                    chatLocalNotice(`  ♥ ${l.name} (#${l.memberNumber}) | ${l.stage} | ${formatDuration(Date.now() - l.startDate)}`);
            }
        },
        {
            Tag: "afc-breakup",
            Description: "[MemberNumber] 解除指定拓展戀人關係",
            Action: (text) => {
                const num = parseInt(text.trim().split(/\s+/)[0]);
                if (isNaN(num) || !isAFCLover(num)) { chatLocalNotice("對方不是你的拓展戀人"); return; }
                const entry = getSharedSettings()?.lovers.find(l => l.memberNumber === num);
                initiateBreakup(num, entry?.name);
            }
        },
        {
            Tag: "afc-lastseen",
            Description: "顯示所有戀人的最後見面時間",
            Action: () => {
                const lovers = getSharedSettings()?.lovers ?? [];
                if (lovers.length === 0) { chatLocalNotice("暫無戀人資料"); return; }
                for (const l of lovers) {
                    const ts  = l.lastSeen;
                    const str = ts ? t('lastSeen', daysSince(ts)) : t('neverRecorded');
                    chatLocalNotice(`${l.name}: ${str}`);
                }
            }
        },
    ];
    // 診斷指令只在除錯模式註冊
    const active = definitions.filter(command => command.Tag !== 'afc-debug-hidden' || isDebug());
    CommandCombine(active);
    registry.add(() => {
        if (!Array.isArray(window.Commands)) return;
        const tags = new Set(active.map(command => command.Tag));
        for (let index = window.Commands.length - 1; index >= 0; index--) {
            if (tags.has(window.Commands[index]?.Tag)) window.Commands.splice(index, 1);
        }
    });
}
