import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildDiagnosticsReport,
  collectCrashDumps,
  diagnosticsFileName,
} from '@main/services/diagnostics.service';
import type { AppInfo } from '@shared/types';

const appInfo: AppInfo = {
  name: 'SecurePass',
  version: '0.1.2',
  electron: '33.4.11',
  chrome: '130.0.0.0',
  node: '20.18.0',
  dataDir: 'C:\\Users\\me\\AppData\\Roaming\\SecurePass',
  platform: 'win32',
};

describe('buildDiagnosticsReport', () => {
  it('collects runtime, settings and log tail', () => {
    const report = buildDiagnosticsReport({
      app: appInfo,
      vaultStatus: {
        initialized: true,
        unlocked: true,
        itemCount: 12,
        autoLockAt: 1_700_000_000_000,
      },
      settings: { autoLockTimeoutMinutes: 10, clearClipboardSeconds: 15 },
      preferences: {
        theme: 'dark',
        language: 'zh-CN',
        accent: 'indigo',
        generatorPosition: 'top',
      },
      logLines: [
        '2026-12-07T21:00:00.000Z [info] 应用启动 | {"version":"0.1.2"}',
        '2026-12-07T21:00:05.000Z [error] [ipc] vault:unlock failed: INVALID_MASTER_PASSWORD',
      ],
      crashDumps: [
        { file: 'dump-1.dmp', sizeBytes: 4096, modifiedAt: '2026-12-07T20:00:00.000Z' },
      ],
      generatedAt: new Date('2026-12-07T21:00:10.000Z'),
    });

    expect(report.generatedAt).toBe('2026-12-07T21:00:10.000Z');
    expect(report.app).toEqual(appInfo);
    // autoLockAt 不进诊断包：时间戳对排查没用，还可能泄露使用习惯
    expect(report.vault).toEqual({ initialized: true, unlocked: true, itemCount: 12 });
    expect(report.settings).toEqual({
      autoLockTimeoutMinutes: 10,
      clearClipboardSeconds: 15,
    });
    expect(report.logLines).toHaveLength(2);
    expect(report.crashDumps[0].file).toBe('dump-1.dmp');
    expect(report.notes.length).toBeGreaterThan(0);
  });

  it('keeps settings empty when the vault is locked', () => {
    const report = buildDiagnosticsReport({
      app: appInfo,
      vaultStatus: { initialized: true, unlocked: false, itemCount: 0, autoLockAt: null },
      settings: null,
      preferences: {
        theme: 'auto',
        language: 'zh-CN',
        accent: 'indigo',
        generatorPosition: 'top',
      },
      logLines: [],
      crashDumps: [],
    });

    expect(report.settings).toBeNull();
    expect(report.vault.unlocked).toBe(false);
    expect(report.logLines).toEqual([]);
  });
});

describe('collectCrashDumps', () => {
  let directory = '';

  beforeEach(async () => {
    directory = await mkdtemp(path.join(tmpdir(), 'securepass-crash-'));
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('lists dump files with their size, newest first', async () => {
    await writeFile(path.join(directory, 'old.dmp'), 'x'.repeat(10));
    await new Promise((resolve) => setTimeout(resolve, 10));
    await writeFile(path.join(directory, 'new.dmp'), 'y'.repeat(20));

    const dumps = await collectCrashDumps(directory);

    expect(dumps.map((dump) => dump.file)).toEqual(['new.dmp', 'old.dmp']);
    expect(dumps[0].sizeBytes).toBe(20);
    expect(dumps[0].modifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('returns an empty list when the directory does not exist', async () => {
    await expect(collectCrashDumps(path.join(directory, 'missing'))).resolves.toEqual([]);
  });
});

describe('diagnosticsFileName', () => {
  it('stamps the local time into the file name', () => {
    expect(diagnosticsFileName(new Date(2026, 11, 7, 21, 15, 3))).toBe(
      'securepass-diagnostics-20261207-211503.json',
    );
  });
});
