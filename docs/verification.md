# 遊戲內驗收清單

單元測試與 VM 測試無法涵蓋伺服器行為。以下項目需要**兩位載入同一版本的玩家**在實際 BC 伺服器驗收。完成後請直接從此清單刪除。

## 關係與同步
- [ ] 頂層 `Target` 的 Hidden 訊息只送達對象：申請 → 接受 → 升格 → 分手 → 恢復，全流程
- [ ] 一方修改戀人／鎖權限後，同房另一方不需查詢即可看到更新（依賴伺服器對 `OnlineSharedSettings` 的房內同步）
- [ ] 戀人進入／離開私人房後，`getLoverRoom()` 與房名分享正確更新
- [ ] Profile 面板 1–10／11–20 分頁與右向三角循環；與 FCM 等 priority 8 overlay 共存
- [ ] 與仍使用舊版 AFC 的對象互動：舊版握手被忽略；細節欄位空白、摘要正常

## 心鎖
- [ ] R135：解鎖分頁、計時到期（含「同時移除拘束」）、清除全部鎖時無 Console `TypeError`（Item Proxy 不接受 nullish 賦值）
- [ ] 上鎖、面板、圖示、換房、重新登入、設定、計時到期
- [ ] 開啟他人心鎖面板：掛鎖者看得到 note／計時，無權限者只看到摘要，編輯後面板刷新
- [ ] 批次換裝、相依物件移除、授權解除、原生安全退出（safeword）
- [ ] 與 BCX 屬性詛咒共存，無反覆還原洗版
- [ ] R135：開啟心鎖物品／重新登入／他人更新外觀後，`Property.Name`、`HeartLockId` 仍在，心鎖未被判為損壞、無反覆復原確認
- [ ] 已被早期 R132 壓縮過的帳號：只在來源可確認時補回標記，不把一般 `HighSecurityPadlock` 認成心鎖
- [ ] 重新登入、換房後 Craft 還原；登入時的復原確認視窗（鍵盤焦點、Escape、換帳號關閉）

## Craft 心鎖範本
- [ ] 製作介面檢查鎖按鈕、本地草稿編輯、確認後保存
- [ ] 排序／刪除／改成普通鎖後範本清理；同槽位重用不繼承舊參數
- [ ] 使用製作品時權限再驗證、實體鎖建立、快照保存
- [ ] 實機重現「同款物品、鎖完整、Craft 消失」並確認補回

## 錯誤處理
錯誤統一經 `src/util/report.js` 的 `reportError` 回報（Console 前綴 `🐈‍⬛ [AFC]`）。

- [ ] **正常遊玩無新警告**：Console 沒有新的 `🐈‍⬛ [AFC]` 警告；出現者代表原本就在發生、但被隱藏的錯誤
- [ ] **心鎖復原失敗**（`restoreLockFromConfig`）：讓 `InventoryLock` 拋錯，最多重試 3 次，第 3 次後只出現一次「復原失敗」本地提示；不再出現「相依物件未載入」的誤導提示；重新登入後恢復嘗試
- [ ] **私人設定損毀**（`getPrivateSettings`）：把 `Player.ExtensionSettings.AFC` 改成非法 JSON 後重新登入，鎖權限（公開的 `lockPerms`）為關閉；在設定頁切換任何選項會出現「儲存失敗」提示且原字串不變；出廠重置可回到正常
- [ ] **掛鎖設定送出失敗**（`convertToHeartLock`）：對他人上心鎖時讓 `ServerSend` 失敗，掛鎖者收到「設定可能未生效」提示，鎖本身仍在，可開面板重新設定
- [ ] **存檔失敗**（`saveAndSync`）：讓 `ServerPlayerExtensionSettingsSync` 失敗，不更新公開摘要、不觸發 `storage-saved`；恢復後下一次存檔正常發布
- [ ] **設定頁儲存失敗**（`savePrivateSettings`）：失敗時顯示提示，且畫面上的選項不會停在「已變更」
- [ ] **出廠重置**（`factoryReset`）：正常時戀人與鎖清空，`AFC_Data` 重新建立並同步，重新整理後仍是空的；任一步驟失敗時顯示該步驟的提示，其餘步驟照常執行
- [ ] **解鎖分頁**（`tabs/unlock.js`）：解鎖失敗（拋錯、權限或鎖已變更、呼叫後仍上鎖）時面板顯示失敗訊息，可再按一次
- [ ] **非心鎖的 padlock 點擊**：操作原生高安全鎖時行為與未安裝插件相同；其他模組在此拋出的錯誤不再被攔下
- [ ] **啟動逾時**（`waitFor`）：遊戲資源或 `ExtensionSettings` 長時間未就緒時，Heart Lock 啟動失敗並清理（Console 有 `Heart Lock 啟動失敗`），不再無限等待；重新登入路徑行為相同

## 版本與環境
- [ ] 對目標 BC 版本設定 `BC_REPO_URL` / `BC_REF`，手動跑一次 `bc-compat` 工作流程

## 尚未深入審查的檔案
`ui/settings-page.js`、`ui/heartlock/*`、`hooks/heartlock/crafting.js`、`compat/r132-craft.js`、`i18n/engine.js`（僅掃描過注入點）。
