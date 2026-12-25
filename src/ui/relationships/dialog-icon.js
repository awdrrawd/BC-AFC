// ════════════════════════════════════════
//  AFC module: dialog-icon.js
//  為 BC 對話選單中「由 AFC 擴充的按鈕」加上前置圖示，讓玩家一眼分辨哪些是拓展功能。
//
//  為什麼用 CSS 而不是改 Option 文字：
//   • BC R134 的對話按鈕是 DOM <button>，標籤以 replaceChildren(字串) 寫入 → 純文字，
//     放 <img>、HTML 或 base64 都只會被當成字面文字顯示。
//   • Option 文字還會經過 SpeechTransformDialog / 翻譯 / 以 "(" 判斷動作式選項，
//     混入圖示字元容易影響這些流程。
//   • ::before 偽元素掛在 .button-label 上；BC 每次 Reload 只會替換 .button-label 的子節點，
//     偽元素不受影響，按鈕被重建時也因為選擇器吃 data-group 而自動套用。
//
//  圖示來自共用的 core/assets.js（與偏好設定同一份 Base64）。
// ════════════════════════════════════════

import { AFC_DIALOG_GROUP } from '../../features/relationships/dialog.js';
import { AFC_ICON } from '../../core/assets.js';

export const AFC_DIALOG_STYLE_ID = 'afc-dialog-style';

export function dialogIconCss() {
    return `
.dialog-dialog-button[data-group="${AFC_DIALOG_GROUP}"] > .button-label::before {
    content: "";
    display: inline-block;
    width: 1.2em;
    height: 1.2em;
    margin-inline-end: 0.4em;
    vertical-align: -0.25em;
    background: url("${AFC_ICON}") center / contain no-repeat;
}`;
}

/** 安裝圖示樣式；registry 卸載時一併移除。重複呼叫不會產生第二份。 */
export function installDialogIconStyle(registry) {
    if (typeof document === 'undefined') return;
    document.getElementById(AFC_DIALOG_STYLE_ID)?.remove();
    const style = document.createElement('style');
    style.id = AFC_DIALOG_STYLE_ID;
    style.textContent = dialogIconCss();
    document.head.appendChild(style);
    registry.add(() => style.remove());
}
