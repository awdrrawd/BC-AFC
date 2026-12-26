// ==UserScript==
// @name         本地測試 - AFC
// @namespace    https://github.com/awdrrawd/BC-AFC
// @version      0.3
// @description  AFC 本地開發載入器
// @author       莉柯莉絲(Likolisu)
// @icon         https://raw.githubusercontent.com/awdrrawd/liko-tool-Image-storage/refs/heads/main/Images/LOGO_2.png
// @supportURL   https://github.com/awdrrawd/BC-AFC
// @downloadURL  https://awdrrawd.github.io/BC-AFC/loader.local.user.js
// @updateURL    https://awdrrawd.github.io/BC-AFC/loader.local.user.js
// @match        https://*.bondageprojects.elementfx.com/R*/BondageClub/
// @match        https://*.bondage-europe.com/R*/BondageClub/
// @match        https://*.bondageeurope.com/R*/BondageClub/
// @match        https://*.bondage-asia.com/club/R*/
// @exclude      *://*/*changelog.html*
// @run-at       document-end
// @grant        none
// ==/UserScript==

window.Liko = window.Liko ?? {};
if (window.Liko.AFC) {
    console.warn('🐈‍⬛ [AFC] ⚠️ 已載入，略過重複匯入。');
} else {
    import(`http://localhost:5175/assets/main.js?v=${Date.now()}`)
        .catch(e => console.error('🐈‍⬛ [AFC] 本地載入失敗（vite preview 有開嗎？）:', e));
}
