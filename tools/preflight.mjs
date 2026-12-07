#!/usr/bin/env node
/**
 * 发布前自检：把「靠人记」的几步变成一条命令。
 *
 * 用法：
 *   node tools/preflight.mjs            # 检查当前工作区
 *   node tools/preflight.mjs --tag v0.1.1   # 额外核对准备打的 tag 与版本号一致
 *
 * 退出码 0 表示全部通过；1 表示有阻塞项（会逐条列出）。
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const tagIndex = args.indexOf('--tag');
const tag = tagIndex >= 0 ? args[tagIndex + 1] : null;
const allowDirty = args.includes('--allow-dirty');

const failures = [];
const notes = [];

const pass = (message) => console.log(`✔ ${message}`);
const fail = (message) => {
  failures.push(message);
  console.log(`✘ ${message}`);
};

const readText = (relative) => readFile(path.join(root, relative), 'utf8');

const pkg = JSON.parse(await readText('package.json'));
const version = pkg.version;

// 1. CHANGELOG 里必须有这个版本的小节，否则用户看不到改了什么
const changelog = await readText('CHANGELOG.md');
if (changelog.includes(`## [${version}]`)) {
  pass(`CHANGELOG.md 有 [${version}] 小节`);
} else {
  fail(`CHANGELOG.md 缺少 [${version}] 小节（当前 package.json 是 ${version}）`);
}

// 2. 发布说明文件：publish 工作流会用它当正文，缺了就只能自动生成
const notesPath = `docs/release-notes/v${version}.md`;
if (existsSync(path.join(root, notesPath))) {
  const notesText = await readText(notesPath);
  pass(`${notesPath} 存在（${notesText.length} 字符）`);
  if (!/signpath/i.test(notesText)) {
    notes.push(`${notesPath} 没提到 SignPath Foundation，申请下载页声明要求时会用得上`);
  }
} else {
  fail(`缺少 ${notesPath}`);
}

// 3. 图标资源：electron-builder 找不到会悄悄退回 Electron 默认图标
for (const icon of ['build/icon.ico', 'build/icon.png']) {
  if (existsSync(path.join(root, icon))) pass(`${icon} 存在`);
  else fail(`缺少 ${icon}（运行 node tools/generate-icon.py 生成）`);
}

// 4. 仓库地址还留着占位符时，更新检查会直接报错
const constants = await readText('src/shared/constants.ts');
const slug = constants.match(/REPOSITORY_SLUG\s*=\s*'([^']*)'/)?.[1] ?? '';
if (slug && !slug.includes('REPO_SLUG')) {
  pass(`REPOSITORY_SLUG = ${slug}`);
} else {
  fail('REPOSITORY_SLUG 还是占位符（运行 node tools/set-repo.mjs <owner>/<repo>）');
}

// 5. tag 与版本号必须一致，否则 Release 标题和资产名会对不上
if (tag) {
  if (tag === `v${version}`) pass(`tag ${tag} 与版本号一致`);
  else fail(`tag ${tag} 与 package.json 的 ${version} 不一致`);
}

// 6. 工作区干净，避免发布出来的东西和提交记录对不上
if (allowDirty) {
  notes.push('跳过工作区检查（--allow-dirty）');
} else {
  try {
    const status = execFileSync('git', ['status', '--porcelain'], {
      cwd: root,
      encoding: 'utf8',
    });
    if (status.trim() === '') pass('工作区干净');
    else
      fail(`工作区有未提交改动：\n${status.trim().split('\n').slice(0, 10).join('\n')}`);
  } catch {
    notes.push('读不到 git 状态（没装 git 或不在仓库里），跳过工作区检查');
  }
}

// 7. 依赖清单：锁文件与 package.json 必须一致
if (existsSync(path.join(root, 'package-lock.json'))) {
  const lock = JSON.parse(await readText('package-lock.json'));
  if (lock.version === version) pass(`package-lock.json 版本同步为 ${version}`);
  else fail(`package-lock.json 是 ${lock.version}，与 package.json 的 ${version} 不同步`);
} else {
  fail('缺少 package-lock.json');
}

// 8. 至少跑过一次门禁的痕迹：产物目录里有主进程输出
const mainOut = 'dist-electron/main/index.js';
if (existsSync(path.join(root, mainOut))) {
  pass(`${mainOut} 存在`);
  notes.push(
    '记得门禁四件套：format:check / typecheck / lint / test:coverage，CI 也会跑',
  );
} else {
  notes.push(`还没构建（缺 ${mainOut}），发布前先 npm run build`);
}

if (notes.length > 0) {
  console.log('\n提醒：');
  for (const note of notes) console.log(`· ${note}`);
}

if (failures.length > 0) {
  console.log(`\n${failures.length} 项阻塞，先修好再打包。`);
  process.exit(1);
}

console.log('\n全部检查通过，可以打 tag 了。');
