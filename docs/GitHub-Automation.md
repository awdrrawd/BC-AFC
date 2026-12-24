# GitHub 自動化設定

## 現有流程

| 工作流程 | 觸發 | 內容 |
|---|---|---|
| `deploy.yml` Validate and deploy | PR、push main | `npm ci` → check:i18n（共用 i18n 副本未被手改）→ lint → test → **check:orphans** → build → check:assets；main 通過後部署 Pages |
| `bc-compat.yml` BC compatibility | 每週一、手動 | 對 BC 原始碼檢查所有被 hook 的函式是否還存在；有缺失時自動開一則 `bc-compat` issue；缺失清單改變時更新並留言，全部恢復後自動關閉（`scripts/bc-compat-issue.mjs`） |
| `codeql.yml` CodeQL | PR、push main、每週三 | 靜態安全分析（HTML 注入、原型污染等） |
| `sync-i18n.yml` Manually sync shared i18n | 手動 | 手動從上游下載共用 i18n 引擎並與目前副本比對：相同就不做任何事；有差異才跑完整檢查，推到 `sync-i18n/<版本>-<sha>` 分支並開 PR（不自動合併、不觸發部署） |
| Dependabot | 每週六 08:04（台北時間） | npm 與 Actions 更新，不自動合併；新版本發布滿 7 天才提出（安全性更新不受影響） |

不需要 PAT 或額外 Secrets，工作流程使用 GitHub 內建 token。未增加自動版本號或自動 Release，避免每次提交就產生發布。

## 一次性手動設定

1. 將變更合併到 main。
2. Settings → Pages → Source 選 **GitHub Actions**。
3. 首次檢查執行後，Settings → Rules → Rulesets 為 main 啟用 *Require a pull request before merging* 與 *Require status checks to pass*，選 **Quality checks**（可再加 **Analyze JavaScript**）。個人維護不必要求其他人審核。
4. 確認 Actions 允許官方 `actions/*` 與 `github/codeql-action/*`；若 github-pages environment 限制分支，允許 main。
5. **BC 相容性檢查**：Settings → Secrets and variables → Actions → *Variables* 新增
   - `BC_REPO_URL`（選填）：Bondage Club 原始碼的 git 網址，需可匿名 clone；留空則用[程式碼鏡像](https://github.com/awdrrawd/Bondage-College-Mirror/tree/bondageclub)。
   - `BC_REF`（選填）：要檢查的分支或標籤，例如 `R135`；留空時，預設鏡像用 `bondageclub` 分支，自訂來源用其預設分支。
   
   設定後到 Actions → BC compatibility → Run workflow 手動跑一次確認。
6. 程式碼掃描：Settings → Code security → 確認 *Code scanning* 已啟用（公開倉庫免費）。

## 本機檢查

| 指令 | 作用 |
|---|---|
| `npm run check` | lint + 測試 + 孤兒模組檢查（CI 的快速部分；CI 另跑 `check:i18n`、`build`、`check:assets`） |
| `npm run check:i18n` | 驗證 `src/i18n/engine.js` 與 `scripts/i18n-source.json` 記錄的 SHA256 一致（離線，不下載） |
| `npm run sync:i18n` | 從共用來源下載最新 i18n 引擎並更新副本與 SHA256（一般透過 `sync-i18n.yml` 手動觸發） |
| `npm run check:assets` | 需先 `build`：檢查七語系鍵一致、值皆為字串，以及 `dist/` 內的字庫與圖片和來源相同 |
| `npm run check:orphans` | 找出沒有任何檔案 import 的 `src/` 模組（刪功能後的殘留） |
| `npm run check:bc -- <BC 原始碼目錄>` | 本機對一份 BC 原始碼做相容性檢查 |
| `npm run setup-hooks` | **選用**：啟用提交前檢查（`.githooks/pre-commit` 會跑 `npm run check`）。停用：`git config --unset core.hooksPath` |

## 它們各自擋住什麼

- **`no-restricted-syntax`（ESLint）**：禁止把動態內容寫入 `innerHTML` / `outerHTML` / `insertAdjacentHTML` / `document.write`。清空容器（`innerHTML = ''`）允許；確實安全的動態 HTML 必須用 `eslint-disable-next-line` 並寫明理由（目前只有日期選擇器，內容全是自行計算的數字）。
- **`check:orphans`**：被刪除功能留下、沒人引用的檔案。
- **`check:bc`**：BC 改名或移除被 hook 的函式。失敗條件只有「存在」；另會把每個 hook 目標的參數列與 `scripts/bc-hook-signatures.json`（目前以 R135Beta2 為基準）比對，不同時印出 `· 簽名變更 …` 提示（不影響結束碼），需人工核對 hook 的 `args[n]` 索引。確認無誤後以 `npm run check:bc -- <BC 目錄> --update-signatures` 更新基準。擴充物品（如 HighSecurityPadlock）的 `Load/Draw/Click` 由 BC 在執行期產生，檢查器以其 `…Hook` 版本判定。
- **CodeQL**：ESLint 抓不到的資料流型問題。

## 刻意沒有加的

- 自動合併 Dependabot、自動 Release／版本號：維持手動，避免誤發布。
- husky 等 hook 套件：改用 git 內建 `core.hooksPath`，不增加依賴。
- 遊戲內端對端測試：需要登入帳號與 BC 環境，無法在 CI 穩定執行；1 對 1 訊息與 `OnlineSharedSettings` 同步仍需手動在遊戲中驗證。
