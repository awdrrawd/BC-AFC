import { createProposalUI, startCountdown } from '../../ui/relationships/proposal.js';

export function scheduleOutgoing(store, key, duration, onExpire) {
    clearRequest(store, key);
    store[key] = {
        timer: setTimeout(() => {
            delete store[key];
            onExpire?.();
        }, duration),
    };
}

export function showIncoming({ store, key, uiId, title, subText, expireMessage, onAccept, onDecline }) {
    if (store[key]) return false;
    const account = Player;
    const memberNumber = Player.MemberNumber;
    const close = () => clearRequest(store, key, uiId);
    const sameAccount = () => Player === account && Player.MemberNumber === memberNumber;
    const element = createProposalUI({
        uiId,
        title,
        subText,
        onAccept: () => {
            if (!sameAccount()) { close(); return; }
            onAccept(close);
        },
        // 只有按下「拒絕」才會走到這裡；逾時與登出只會 close。
        onDecline: () => {
            const current = sameAccount();
            close();
            if (current) onDecline?.();
        },
    });
    if (!element) return false;
    const timer = startCountdown(uiId, `${uiId}-sub`, close, expireMessage);
    store[key] = { timer, uiId };
    return true;
}

export function clearRequest(store, key, fallbackUiId) {
    const request = store[key];
    if (request?.timer != null) {
        clearTimeout(request.timer);
        clearInterval(request.timer);
    }
    document.getElementById(request?.uiId ?? fallbackUiId)?.remove();
    delete store[key];
}

export function clearRequestStore(store) {
    for (const key of Object.keys(store)) clearRequest(store, key);
}
