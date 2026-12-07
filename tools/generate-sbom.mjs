#!/usr/bin/env node
/**
 * 生成 CycloneDX 1.5 格式的 SBOM（软件物料清单）。
 *
 * 数据来源：package-lock.json 的 packages 表 + node_modules/<name>/package.json 的 license 字段。
 * 不联网、不装依赖，跑完把文件写到指定位置（默认 release/sbom.cdx.json）。
 *
 * 用法：
 *   node tools/generate-sbom.mjs [--out release/sbom.cdx.json] [--include-dev]
 *
 * 默认只列运行时依赖；加 --include-dev 会把开发依赖也写进去（scope 标成 optional）。
 */
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const outPath = path.resolve(
  root,
  outIndex >= 0 ? args[outIndex + 1] : 'release/sbom.cdx.json',
);
const includeDev = args.includes('--include-dev');

const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));

const pkg = await readJson(path.join(root, 'package.json'));
const lock = await readJson(path.join(root, 'package-lock.json'));

/** package-lock 里没有 license 字段，这里去 node_modules 里补；装不全时留空。 */
async function readLicense(name) {
  try {
    const manifest = await readJson(
      path.join(root, 'node_modules', name, 'package.json'),
    );
    if (typeof manifest.license === 'string') return manifest.license;
    if (
      manifest.license &&
      typeof manifest.license === 'object' &&
      manifest.license.type
    ) {
      return manifest.license.type;
    }
    if (Array.isArray(manifest.licenses)) {
      return manifest.licenses
        .map((entry) => entry?.type)
        .filter(Boolean)
        .join(' OR ');
    }
  } catch {
    // 没装这个包（可选依赖在别的平台上跳过）就留空
  }
  return null;
}

function toPurl(name, version) {
  if (name.startsWith('@')) {
    const [scope, rest] = name.slice(1).split('/');
    return `pkg:npm/%40${scope}/${rest}@${version}`;
  }
  return `pkg:npm/${name}@${version}`;
}

function licenseEntry(license) {
  if (!license) return undefined;
  // SPDX 表达式（含空格或 OR/AND）放 expression，单标识放 id
  const isExpression = /[\s()]|(\bOR\b)|(\bAND\b)|\bWITH\b/.test(license);
  return [{ license: isExpression ? { expression: license } : { id: license } }];
}

const entries = Object.entries(lock.packages ?? {}).filter(([key]) => key !== '');
const components = [];

for (const [key, meta] of entries) {
  if (!meta.version) continue;
  if (meta.dev && !includeDev) continue;
  const name = key.replace(/^.*node_modules\//, '');
  const license = await readLicense(name);
  components.push({
    type: 'library',
    'bom-ref': toPurl(name, meta.version),
    name,
    version: meta.version,
    purl: toPurl(name, meta.version),
    scope: meta.dev ? 'optional' : 'required',
    ...(license ? { licenses: licenseEntry(license) } : {}),
  });
}

components.sort((left, right) => left.name.localeCompare(right.name));

const bom = {
  bomFormat: 'CycloneDX',
  specVersion: '1.5',
  serialNumber: `urn:uuid:${randomUUID()}`,
  version: 1,
  metadata: {
    timestamp: new Date().toISOString(),
    tools: [
      { vendor: 'SecurePass Contributors', name: 'generate-sbom', version: '1.0.0' },
    ],
    component: {
      type: 'application',
      'bom-ref': toPurl(pkg.name, pkg.version),
      name: pkg.name,
      version: pkg.version,
      purl: toPurl(pkg.name, pkg.version),
      licenses: licenseEntry(pkg.license ?? 'MIT'),
    },
  },
  components,
};

await mkdir(path.dirname(outPath), { recursive: true });
await writeFile(outPath, `${JSON.stringify(bom, null, 2)}\n`, 'utf8');

const withLicense = components.filter((component) => component.licenses).length;
console.log(
  `SBOM 已写入 ${path.relative(root, outPath)}：${components.length} 个组件，其中 ${withLicense} 个带许可证信息`,
);
