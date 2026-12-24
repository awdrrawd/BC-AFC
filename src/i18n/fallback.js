// ════════════════════════════════════════
//  AFC i18n 內建後備（TW + EN）
//  直接打包 Translation/ 的 JSON（單一來源，不另外手抄一份）。
//  作用：執行期字庫尚未載入或 fetch 失敗時，UI 不會顯示 raw key。
//  共用引擎只處理「缺某語言時退 EN」，不處理「整份字庫沒載到」，所以仍需要這層。
// ════════════════════════════════════════
import { L10N } from './l10n.js';
import afcEN from '../../Translation/afc/EN.json';
import afcTW from '../../Translation/afc/TW.json';
import hlEN from '../../Translation/hl/EN.json';
import hlTW from '../../Translation/hl/TW.json';

// { key: text } ×語言 → 引擎的 { key: { EN, TW } }
const toTable = (en, tw) => Object.fromEntries(
    Object.keys(en).map(key => [key, { EN: en[key], TW: tw[key] ?? en[key] }]));

export function registerFallback() {
    L10N.register('afc', toTable(afcEN, afcTW));
    L10N.register('hl', toTable(hlEN, hlTW));
}
