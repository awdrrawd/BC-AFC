# BC R132 / R135 / BCX 相容處理

依 R132Beta3 原始碼調整；R135 核對見第 9 節。目標版本為 R135；已移除 R134 專用相容程式（R132 的壓縮與 Craft 相容仍保留）。這份文件描述**目前的相容機制與限制**；各項是否已在實際伺服器通過，見 [verification.md](verification.md)。BC 改版後函式是否仍存在由每週的 `bc-compat` 工作流程檢查（見 [GitHub-Automation.md](GitHub-Automation.md)）。

## 相容模組

| 檔案 | 目的 | 可否移除 |
|---|---|---|
| `compat/r132-heartlock.js` | 心鎖屬性在 R132 壓縮／解壓縮時不遺失 | 僅在 BC 不再壓縮屬性時 |
| `compat/heartlock-markers.js` | R132 相容使用：AFC 標記欄位清單與型別檢查 | 否 |
| `compat/r132-craft.js` | 補齊舊 Craft 資料的 `Partial` 標記 | 是；**刻意保留**：BC 仍在調整道具屬性資料安全，每次改動都要重寫搬遷，待格式穩定後連同 `crafting/recipes.js` 的 R132／R133 鍵值相容一併移除 |
| `compat/bcx-heartlock.js` | 與 BCX 詛咒共存 | 否 |
| `hooks/heartlock/removal.js` | R132 移除入口的心鎖保護 | 否 |

## 主要技術處理

### 1. 屬性壓縮
R132 的 `ItemPropertiesCompress` 會丟棄 `Name`、`HeartLockId`、`LockPickSeed`、`ExclusiveUnlock`；心鎖實際使用 `HighSecurityPadlock`，只登記獨立資產無法解決。

- `r132-heartlock.js` 僅保留這四個欄位（型別正確才保留），**不放寬**一般物品或其他插件屬性的白名單，並遵守 `allowLocks:false` 與 `omit`。
- 已遺失識別欄位的舊存檔：於角色刷新、外觀對帳、Hidden 資料到達後補回標記，條件為帳號、物品、掛鎖者、lockId 全部相符。沒有設定、已解鎖、資產／掛鎖者不符、已有不同 lockId 時**不補回、不重新上鎖、不覆蓋**；不猜測已遺失的自訂值。
- 私人備份維持完整 JSON：R132 `ServerPlayerExtensionSettingsSync` 直接傳送 ExtensionSettings，不經壓縮；**不要**改存會省略預設值的 appearance bundle。房內設定廣播不含完整快照與復原歷史。

### 2. 物品移除
R132 的移除契約是槽位陣列、`InventoryRemoveItems` 與 `Item[]` 回傳。

- 保護改在共同入口 `InventoryRemoveItems`；原生 `InventoryRemove` 負責轉換單一／多個槽位。
- 混合批次保留可移除項目，被阻擋時回傳空陣列；涵蓋 `RemoveItemOnRemove` 相依項目、型別條件與呼叫端覆寫。設定清理與通知只對實際移除項目執行一次。
- 計時到期與復原流程維持放行。`ChatRoomSafewordRelease` 呼叫期間有受限放行旗標（失敗也會解除），`CharacterReleaseTotal` 不會復原心鎖；移除後仍清理設定。

### 3. Craft 還原
R132 將穿戴中的 Craft 改為精簡資料（#6561），#6653 補上 `InventoryWear` 的完整／精簡支援。

- 重穿時**不**把精簡 Craft 交給 `InventoryWear`；改用原生 `CraftingValidate(..., partial=true)` 驗證快照副本，再還原製作者、名稱、說明與 Effects（不重套製作時的顏色、鎖或選項）。
- 穿戴額外難度傳 0，再還原 `snapshot.difficulty`。
- 完整性檢查可補回「同款物品缺失的 Craft」，要求既有心鎖識別、掛鎖者、快照槽位／資產相符；不覆寫現有 Craft、不影響無心鎖物品。
- 重穿使用 `Refresh=false`，Craft 與心鎖完成後才依 `updateUI` 刷新，避免先送出未完成的普通物品。
- `r132-craft.js` 只補資料（掛 `ServerBundledItemToAppearanceItem`、`InventoryCraft`），**不**做 dialog 傳參或 ExpressionQueue 修補；「dialog 看不到 Craft」不能據此判定 Craft 已遺失。

### 4. 完整快照
`_fullSnapshot`（`version: 2, format: "runtime"`）保存 asset / group / family、完整 Property、Craft、Color、Difficulty。**必須在心鎖標記與最終顏色處理完成後擷取**。遠端 Apply 隨附完成上鎖的快照；舊版 Apply 沒有快照時，等待匹配的實體鎖，不從未上鎖的替代品建立備份。還原同一 lockId／owner 時保留原生鑰匙名單與鎖選項。

### 5. 衝突冷卻與合法移除
完整角色、單一角色、單件物品同步與定時完整性檢查共用滑動視窗：**14 秒內第 4 次衝突，暫停自動復原 120 秒**（`GRAB_WINDOW_MS` / `GRAB_COOLDOWN_MS`）。同批多個部位只算一次；登出與換帳號重設；冷卻期間合法移除仍會清理資料。

合法解除後的資料清理與 `removedLocks` 規則見 [Storage.md](Storage.md#心鎖資料樹)。**同步重建物品時的暫時移除不是合法解鎖**；外觀重讀與震動計時器不得因物品短暫消失而刪設定。

### 6. 原生替換與重複部位
原生 `CharacterAppearanceSetItem` 會先移除再 append 新物品。若 AFC 阻擋移除步驟，同一 group 會出現重複物品，導致 `DirectedGraph` 報 `componentGraph.adjacencyList[v] is not iterable`。

- 伺服器同步讓 BC 完成原生替換，再由 AFC 對帳；本地未授權替換在進入原生替換**之前**拒絕，不做半套替換。
- 清理既有重複部位僅限保存的 AFC asset／owner／lockId 能明確識別保留項目時；不碰其他插件物品，不修改或略過 Graph 循環檢查。

### 7. Craft 心鎖範本
原生 Craft 的 `Lock` 存空字串，心鎖設定另存 `ExtensionSettings.AFC_HeartLock.craftLocks`，因此未安裝插件、未購買 `HighSecurityPadlock` 時白名單不會清掉自訂鎖。普通 Craft 匯出不含這份設定，匯入到另一帳號需重新設定。保存與清理規則見 [Storage.md](Storage.md#craft-範本生命週期)；成功套用 Craft 後才建立實體心鎖，已有鎖不覆蓋，預覽與 `PreConfigureItem=false` 不產生真鎖。

### 8. BCX 共存
上鎖或還原後重新蓋章 BCX 的 curse 基準，避免心鎖額外 Property（`Name` / `HeartLockId` / `ExclusiveUnlock`）被 BCX `curseTick` 判為改動而反覆還原洗版。無 BCX 時所有呼叫為 no-op。

### 9. R135 核對（`GameVersion = "R135"`）
對照 R135 正式版原始碼與 CHANGELOG 逐項核對；全部 55 個 hook 目標存在，參數列記錄於 `scripts/bc-hook-signatures.json`。

- **Item 是 Proxy（#7048）**：對 `Asset`／`Color`／`Difficulty`／`Property` 賦 `null`／`undefined` 或 `delete` 會丟 `TypeError`。解鎖後只剩空殼的 `Property` 一律改設 `{}`（`lock.js` 的 `resetEmptyProperty`）。測試以 R135 原生 handler 驗證（`test/fixtures/r135-item-proxy.txt`）。
- **`ItemPropertiesValidate`**：R134 起被 `ExtendedItemInit`、`ValidationSanitizeProperties`、`ItemPropertiesDecompress` 呼叫並覆寫 `Item.Property`。R135 正式版對沒有 `PropertyData` 條目的欄位**原樣放行**（原始碼 TODO 仍在），`Name`／`HeartLockId`／`ExclusiveUnlock` 因此不會被清掉，不需要專用 hook。`test/r135-validate.test.js` 以原生函式文字驗證；若 BC 日後改為拒絕未知欄位，該測試會失敗。
- **`ChatRoomSyncSingle`** 已是棄用空函式，socket 事件直接呼叫 `ChatRoomSyncCharacter`；AFC 對兩者掛同一邏輯，`ChatRoomSyncSingle` 的 hook 不會被觸發但無害。
- `CharacterAppearanceSetItem` 第 4 參數可為 `{ color, difficultyFactor, initExtendedItem }`；AFC 只讀 `args[0..2]`。
- `ItemPropertiesCompress`／`Decompress` 由 `PropertyData` 驅動，`allowLocks`／`omit` 同名，標記回補 hook 仍有效。
- Character `Appearance` 為唯讀（#7069）：AFC 不直接改陣列。
- 資訊頁為 DOM 畫面：按鈕與面板為 DOM 元素；BC 原生關係燈號依 `.information-sheet-owner`／`.information-sheet-lover` 內兩個 `.information-sheet-copy` 辨識。
- `CraftingValidate` 不再轉換舊 `Craft.Type`；`r132-craft.js` 只在 `GameVersion` 為 R132 時作用，R135 為 no-op。
- `LockPickSeed` 驗證要求 0..n-1 的排列；AFC 使用的種子符合。

## 已知限制

- 快照本來就沒有 Craft 時無法復原；已遺失且未保存的歷史欄位無法追溯。
- 「無心鎖的一般衣物也全部掉 Craft」尚無法歸因，需遊戲內重現並排除其他插件／同步來源。
- 對端未安裝 AFC 或為舊版時，自訂資料可能再次被丟棄；VM 測試無法取代混合版本驗收。
- R135 的壓縮格式（逐圖層數值改為字串）與 `ItemPropertiesCompress` 本體的行為只靠讀碼與選項名稱核對，尚無像 R132 那樣的原生函式測試。
- 本文件不代表所有 BC 版本的相容保證。

## 測試

`test/r132.test.js`、`craft-lock.test.js`、`craft-restore.test.js`、`craft-key-upgrade.test.js`、`r132-craft-data.test.js` 使用 `test/fixtures/` 內的 R132 原生函式摘錄（附來源 SHA256）；物品穿戴與伺服器更新為測試替身。更新 BC 版本時須同步更新摘錄與 SHA256。`r135-validate.test.js` 直接執行 R135 的 `ItemPropertiesValidate` 原文（`fixtures/r135-validate.txt`，附 SHA256），`PropertyData` 為只含必要條目的替身；`r135-item-proxy.test.js` 執行 R135 原生的 Item Proxy handler（`fixtures/r135-item-proxy.txt`）。
