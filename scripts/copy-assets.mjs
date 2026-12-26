// Stage self-hosted assets into public/ (which vite deploys to Pages root):
//   Images/*.png -> public/    (AFC 設定圖示 + 心形鎖圖片)
// Edit the sources in Images/; build refreshes public/. Deployed images are then
// served at https://awdrrawd.github.io/BC-AFC/<name>.png
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { buildArchitecture } from './build-architecture.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

function copyInto(srcDir, dstDir, filter) {
  const from = root + srcDir;
  if (!existsSync(from)) { console.warn(`🐈‍⬛ [AFC] ⚠️ 找不到 ${srcDir}，略過`); return; }
  mkdirSync(root + dstDir, { recursive: true });
  let n = 0;
  for (const name of readdirSync(from)) {
    if (filter && !filter(name)) continue;
    copyFileSync(from + name, root + dstDir + name);
    n++;
  }
  console.log(`🐈‍⬛ [AFC] ${srcDir} -> ${dstDir} (${n} 檔)`);
}

mkdirSync(root + 'public', { recursive: true });
copyInto('Images/', 'public/', n => /\.png$/i.test(n));
// 翻譯字庫：每 namespace / 每語言一份純 JSON，執行期按需載入。
rmSync(root + 'public/Translation/', { recursive: true, force: true });
copyInto('Translation/afc/', 'public/Translation/afc/', n => n.endsWith('.json'));
copyInto('Translation/hl/', 'public/Translation/hl/', n => n.endsWith('.json'));
// 字庫線上編輯頁：https://awdrrawd.github.io/BC-AFC/Translation/
copyInto('Translation/', 'public/Translation/', n => n === 'index.html');
// Loader 的 @updateURL／@downloadURL：https://awdrrawd.github.io/BC-AFC/loader.user.js
copyInto('', 'public/', n => n === 'loader.user.js' || n === 'loader.local.user.js');

// 互動式架構圖：依實際檔案清單產生，隨 Pages 一併發布
// https://awdrrawd.github.io/BC-AFC/docs/afc-architecture.html
buildArchitecture(root);
