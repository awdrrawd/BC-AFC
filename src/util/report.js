// 回報「刻意吞掉、讓流程繼續」的錯誤：保留原始錯誤物件（含 stack），不改變控制流程。
// 許多呼叫點位於每幀／定時迴圈，同一個錯誤每分鐘最多輸出一次。
const REPEAT_MS = 60000;
const MAX_KEYS = 200;
const seen = new Map();

export function reportError(scope, error, level = 'warn') {
    // 會在 catch 區塊內被呼叫，本身絕不可再拋錯而蓋掉原本的流程。
    try {
        const key = `${scope}|${error?.name}|${error?.message ?? String(error)}`;
        const now = Date.now();
        const last = seen.get(key);
        if (last && now - last.at < REPEAT_MS) { last.suppressed++; return; }
        if (seen.size >= MAX_KEYS) seen.clear();
        seen.set(key, { at: now, suppressed: 0 });
        const note = last?.suppressed ? `（期間另有 ${last.suppressed} 次相同錯誤）` : '';
        console[level](`🐈‍⬛ [AFC] ${scope}${note}:`, error);
    } catch { /* 回報本身失敗時只能放棄 */ }
}
