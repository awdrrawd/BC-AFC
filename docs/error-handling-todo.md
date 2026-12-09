# 錯誤處理待辦

第一階段讓被吞掉的錯誤**看得見**（`src/util/report.js` 的 `reportError`），控制流程不變。
第二階段已處理會改變行為的項目（過寬的 `catch`、吞掉真實錯誤）；本檔只保留**待遊戲內驗收**的項目，
驗收通過即刪除該列。

## 待遊戲內驗收

| 項目 | 驗收方式 |
|---|---|
| 正常遊玩無新警告 | Console 是否出現新的 `🐈‍⬛ [AFC]` 警告；出現者代表原本就在發生、但被隱藏的錯誤 |
| 心鎖復原失敗（`restoreLockFromConfig`） | 讓 `InventoryLock` 拋錯：最多重試 3 次，第 3 次後只出現一次「復原失敗」本地提示；不再出現「相依物件未載入」的誤導提示；重新登入後恢復嘗試 |
| 私人設定損毀（`getPrivateSettings`） | 把 `Player.ExtensionSettings.AFC` 改成非法 JSON 後重新登入：鎖權限（公開的 `lockPerms`）為關閉；在設定頁切換任何選項會出現「儲存失敗」提示且原字串不變；初廠設定可重置回正常 |
| 掛鎖設定送出失敗（`convertToHeartLock`） | 對他人上心鎖時讓 `ServerSend` 失敗：掛鎖者收到「設定可能未生效」提示，鎖本身仍在，可開面板重新設定 |
| 存檔失敗（`saveAndSync`） | 讓 `ServerPlayerExtensionSettingsSync` 失敗：不更新公開摘要、不觸發 `storage-saved`；恢復後下一次存檔正常發布 |
| 設定頁儲存失敗（`savePrivateSettings`） | 失敗時顯示提示，且畫面上的選項不會停在「已變更」 |
| 初廠設定（`factoryReset`） | 正常：戀人與鎖清空，`AFC_Data` 重新建立並同步，重新整理後仍是空的；任一步驟失敗：顯示失敗步驟的提示，其餘步驟照常執行 |
| 解鎖分頁（`tabs/unlock.js`） | 解鎖失敗（拋錯、權限或鎖已變更、呼叫後仍上鎖）時面板顯示失敗訊息，可再按一次 |
| 非心鎖的 padlock 點擊 | 操作原生高安全鎖時行為與未安裝插件相同；其他模組在此拋出的錯誤不再被攔下 |
| 啟動逾時（`waitFor`） | 遊戲資源或 `ExtensionSettings` 長時間未就緒時，Heart Lock 啟動失敗並清理（Console 有 `Heart Lock 啟動失敗`），不再無限等待；重新登入路徑行為相同 |
