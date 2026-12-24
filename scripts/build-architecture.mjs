// 由 docs/architecture-map.json（功能說明）＋實際檔案清單產生互動式架構圖。
//   node scripts/build-architecture.mjs   → public/docs/afc-architecture.html
// 新增檔案：符合功能的 rest 樣式者自動歸入該功能的「其他檔案」，其餘列在「未分類」。
// 刪除／改名檔案：自動從圖上消失（建置時印出提示），不會留下失效連結。
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PLACEHOLDER = '/*@@FEATURES@@*/[]';
const ROOTS = ['src', 'test', 'scripts', 'docs', 'Translation', '.github/workflows'];
// 這些檔案一定要出現在圖上；沒被任何功能收錄就列入「未分類」
const TRACKED = 'src/**/*.js,test/*.test.js,scripts/*.mjs,.github/workflows/*.yml';

// 只支援 `*`（單層）與 `**/`（任意層）
const toRegExp = glob => new RegExp(`^${glob.split('**/').map(part => part
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '[^/]*')).join('(?:.*/)?')}$`);
const matcher = patterns => {
    const list = patterns.split(',').map(toRegExp);
    return file => list.some(re => re.test(file));
};

export function listFiles(root, directory) {
    return readdirSync(resolve(root, directory), { withFileTypes: true }).flatMap(entry => {
        const path = `${directory}/${entry.name}`;
        return entry.isDirectory() ? listFiles(root, path) : [path];
    }).sort();
}

export function buildFeatures(map, files) {
    const claimed = new Set();
    const stale = [];
    const expand = patterns => patterns.split(',').flatMap(pattern => {
        const found = files.filter(matcher(pattern));
        if (!found.length) stale.push(pattern);
        return found;
    });
    // 先處理所有明確指定的檔案，rest 才不會搶走別的功能的檔案
    const features = map.map(feature => ({
        ...feature,
        branches: feature.branches.map(([name, desc, patterns]) => {
            const found = expand(patterns);
            found.forEach(file => claimed.add(file));
            return [name, desc, found.join(',')];
        }).filter(branch => branch[2]),
    }));
    const takeRest = patterns => {
        const match = matcher(patterns);
        const found = files.filter(file => !claimed.has(file) && match(file));
        found.forEach(file => claimed.add(file));
        return found;
    };
    for (const feature of features) {
        if (!feature.rest) continue;
        const found = takeRest(feature.rest);
        if (found.length) feature.branches.push(['其他檔案', '新增但尚未撰寫說明的檔案', found.join(',')]);
        delete feature.rest;
    }
    const unsorted = takeRest(TRACKED);
    if (unsorted.length) features.push({
        group: '未分類', name: '未分類檔案', desc: '尚未歸屬任何功能的檔案；需要說明時編輯 docs/architecture-map.json。',
        branches: unsorted.map(file => [file.split('/').pop(), '未分類', file]),
    });
    return { features, stale };
}

export function buildArchitecture(root) {
    const map = JSON.parse(readFileSync(resolve(root, 'docs/architecture-map.json'), 'utf8'));
    const template = readFileSync(resolve(root, 'docs/afc-architecture.html'), 'utf8');
    if (!template.includes(PLACEHOLDER)) throw Error('docs/afc-architecture.html 缺少資料佔位符');
    const { features, stale } = buildFeatures(map, ROOTS.flatMap(directory => listFiles(root, directory)));
    // 跳脫 `<`，避免資料中的文字提前結束 <script>
    const literal = JSON.stringify(features).replaceAll('<', '\\u003c');
    mkdirSync(resolve(root, 'public/docs'), { recursive: true });
    writeFileSync(resolve(root, 'public/docs/afc-architecture.html'), template.replace(PLACEHOLDER, () => literal));
    for (const pattern of stale) console.warn(`🐈‍⬛ [AFC] ⚠️ architecture-map.json 找不到檔案：${pattern}`);
    console.log('🐈‍⬛ [AFC] 架構圖 -> public/docs/afc-architecture.html');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    buildArchitecture(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
}
