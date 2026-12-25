// ════════════════════════════════════════
//  HeartLock module: config.js
//  常數 + 面板座標 + 配色。圖片網址在 core/assets.js。
// ════════════════════════════════════════

import { HEARTLOCK_IMAGE } from '../../core/assets.js';

export const MOD_VER = '2.6.0';

export const HEARTLOCK_NAME   = 'Heart Padlock';
export const HSLOCK_NAME      = 'HighSecurityPadlock';
export const MOD_NAME         = 'HeartLockBC';
export const EXT_KEY          = 'AFC_HeartLock';

export const VIBE_INTERVAL_MS = 5000;
export const HEART_LOCK_PICK_SEED = '8,3,5,10,4,2,6,7,1,9,0,11';
export const MAX_TEXT         = 500; //note最大字數
export const VIBE_MSG_CYCLE   = 12;  // 12 × 5s = 60 秒發一次震動訊息

export const PX = 1110; export const PY  = 15;
export const PW = 870;  export const PH  = 950;
export const TAB_H = 60;
export const CX = PX + 20; export const CY = PY + TAB_H + 10;
export const CW = PW - 40;
export const TAB_OVERVIEW = 'overview';
export const TAB_NOTE     = 'note';
export const TAB_TIMER    = 'timer';
export const TAB_CONTROL  = 'control';
export const TAB_UNLOCK   = 'unlock';

export const CC = {
    bg: '#0f0008', panel: '#1a0010', border: '#8B1A4A', acc: '#CC2266',
    tSel: '#8B1A4A', tOff: '#280a1c', text: '#FFFFFF', sub: '#CC99BB',
    dim: '#555555', gold: '#FFCC66', btn: '#280a1c', btnA: '#8B1A4A', danger: '#5a0a0a',
};

export const IMG_COL = Math.floor(CW * 3 / 7);

export const LBL_X    = CX + IMG_COL - 17;

export const NOTE_TA_ID    = 'HeartLockNoteTA';
export const NOTE_OVERLAY_ID = 'HeartLockNoteOverlay';

export const TMR_ROW_H   = 44;
export const TMR_GAP     = 10;
export const TMR_REM_Y   = CY + 56;
export const TMR_DDAT_Y  = TMR_REM_Y + TMR_ROW_H + TMR_GAP;
export const TMR_VAL_X   = CX + 170;
export const TMR_PM = [
    { l:'-7d', dx:0, dh:-7*24 }, { l:'-1d', dx:1, dh:-24 },
    { l:'-1h', dx:2, dh:-1    }, { l:'+1h', dx:3, dh:1   },
    { l:'+1d', dx:4, dh:24    }, { l:'+7d', dx:5, dh:7*24 },
];

export const GRAB_WINDOW_MS   = 14000;
export const GRAB_COOLDOWN_MS = 120000;

// 預設 storage（previewImage 指向自架心鎖圖）
export const DEFAULT_STORAGE = { debug: false, previewImage: HEARTLOCK_IMAGE, padlocks: {}, updatedAt: 0 };

// DOM 面板容器 id（panel 與 tabs 共用）
export const HL_PANEL_ID = 'HeartLockDOMPanel';
