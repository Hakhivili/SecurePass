import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import type { AppInfo, AppSettings, VaultStatus } from '@shared/types';
import type { UiPreferences } from '@shared/types';
import { logError } from './log.service';

/** 诊断包里每个崩溃转储的描述。只记录文件名与大小，不上传、不读内容。 */
export interface CrashDumpInfo {
  file: string;
  sizeBytes: number;
  modifiedAt: string;
}

/** 导出诊断包时可以带上的上下文，全部来自本机、不含密码库内容。 */
export interface DiagnosticsInput {
  app: AppInfo;
  vaultStatus: VaultStatus;
  settings: AppSettings | null;
  preferences: UiPreferences;
  logLines: string[];
  crashDumps: CrashDumpInfo[];
  generatedAt?: Date;
}

export interface DiagnosticsReport {
  generatedAt: string;
  app: AppInfo;
  vault: {
    initialized: boolean;
    unlocked: boolean;
    itemCount: number;
  };
  settings: AppSettings | null;
  preferences: UiPreferences;
  crashDumps: CrashDumpInfo[];
  logLines: string[];
  notes: string[];
}

/**
 * 组装诊断包。
 *
 * 这里刻意只挑「配置 + 计数 + 日志尾部 + 崩溃文件名」：
 * 记录内容、主密码、密钥都不在 `DiagnosticsInput` 里，所以即便未来有人往里加字段，
 * 也必须先改这个类型——不会因为漏了一个过滤而把明文带出去。
 */
export function buildDiagnosticsReport(input: DiagnosticsInput): DiagnosticsReport {
  const generatedAt = (input.generatedAt ?? new Date()).toISOString();
  return {
    generatedAt,
    app: input.app,
    vault: {
      initialized: input.vaultStatus.initialized,
      unlocked: input.vaultStatus.unlocked,
      itemCount: input.vaultStatus.itemCount,
    },
    settings: input.settings,
    preferences: input.preferences,
    crashDumps: input.crashDumps,
    logLines: input.logLines,
    notes: [
      '诊断包由用户手动导出，应用不会自动上传。',
      '包含日志尾部（已按字段名与长 base64 脱敏）、运行环境与配置项，不含记录内容与主密码。',
      '崩溃转储只列文件名与大小，原始 dump 仍留在本机。',
    ],
  };
}

/** 列出崩溃转储目录里的文件；目录不存在时返回空数组。 */
export async function collectCrashDumps(directory: string): Promise<CrashDumpInfo[]> {
  try {
    const entries = await readdir(directory, { withFileTypes: true });
    const dumps: CrashDumpInfo[] = [];
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const full = path.join(directory, entry.name);
      const info = await stat(full);
      dumps.push({
        file: entry.name,
        sizeBytes: info.size,
        modifiedAt: info.mtime.toISOString(),
      });
    }
    return dumps.sort((left, right) => right.modifiedAt.localeCompare(left.modifiedAt));
  } catch (error) {
    logError('[diagnostics] 读取崩溃转储目录失败', error);
    return [];
  }
}

/** 文件名的默认形态：securepass-diagnostics-20261207-211500.json */
export function diagnosticsFileName(now: Date = new Date()): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  const stamp =
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `securepass-diagnostics-${stamp}.json`;
}
