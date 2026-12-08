# 錯誤處理待辦

第一階段只讓被吞掉的錯誤**看得見**（`src/util/report.js` 的 `reportError`），控制流程不變。
以下項目會改變行為，需個別處理並在遊戲內驗收；完成即刪除該列。

## 高：錯誤會導致錯誤狀態

| 位置 | 問題 | 建議方向 |
|---|---|---|
| `features/heartlock/lock.js` `restoreLockFromConfig` | `InventoryLock` 拋錯後仍走 `_markPendingRestore`：被當成「相依物件未載入」，提示誤導，且該部位停止自動復原 | 區分「資產缺失」與「上鎖失敗」；後者有限次重試 |
| `core/settings.js` `getPrivateSettings` | 解析失敗時回傳預設值（含 `enableAFCLock: true`），會同步到公開權限；之後任何儲存都覆蓋原資料 | 權限改為 fail-closed；保留原字串，解析失敗時禁止覆寫 |
| `features/heartlock/lock.js` `convertToHeartLock` | `HeartLockApply` 送出失敗仍繼續同步物品，穿戴者可能收不到計時等設定 | 回傳成敗，失敗時提示掛鎖者或重送 |
| `features/heartlock/storage.js` `saveAndSync` | 持久化失敗後仍發布公開摘要並發出 `storage-saved` | 回傳成敗；決定失敗時是否停止發布 |

## 中：使用者無從得知失敗

| 位置 | 問題 | 建議方向 |
|---|---|---|
| `core/settings.js` `savePrivateSettings` | 呼叫端無法知道儲存失敗，UI 顯示已變更 | 回傳 boolean，UI 提示 |
| `core/storage.js` `factoryReset` | 單一大 `try`，中途失敗會停在半重置狀態，畫面沒有提示 | 分步回報，失敗時顯示訊息 |
| `ui/heartlock/tabs/unlock.js` | 解鎖拋錯時按鈕看似沒反應 | 面板顯示失敗訊息 |
| `hooks/heartlock/index.js` `...PadlockClick` | 非心鎖的點擊也被 `try/catch` 包住，會攔下 BC 或其他模組的錯誤 | 移除 `try/catch`，讓錯誤照原路拋出 |

## 低：結構性

| 位置 | 問題 | 建議方向 |
|---|---|---|
| `features/heartlock/util.js` `waitFor` | `timeout = 0` 時會無限等待；呼叫端也忽略逾時回傳值 | 設上限並處理 `false` |
| `core/core-init.js` 重新登入路徑 | `initHeartLock(...).catch(console.error)` 不像首次啟動會呼叫 `cleanupHeartLock()` | 兩條路徑共用同一錯誤處理 |
| `i18n/engine.js` | 有靜默的 `.catch(() => {})`；本檔是同步副本 | 在上游 `BC_i18n.js` 修改後再同步 |

## 待遊戲內確認

- 正常遊玩時 Console 是否出現新的 `🐈‍⬛ [AFC]` 警告；出現者代表原本就在發生、但被隱藏的錯誤。
