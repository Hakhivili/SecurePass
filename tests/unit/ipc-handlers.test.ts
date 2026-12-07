import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError, ErrorCode } from '@shared/errors';
import { IPC } from '@shared/types';
import type { AppContext } from '@main/app-context';

const electronStub = vi.hoisted(() => ({
  handlers: new Map<string, (event: unknown, ...args: unknown[]) => unknown>(),
  setTitleBarOverlay: vi.fn(),
  openPath: vi.fn(),
  openExternal: vi.fn(),
  showSaveDialog: vi.fn(),
  crashDumpsPath: 'C:\\Users\\me\\AppData\\Roaming\\SecurePass\\Crashpad',
}));

vi.mock('electron', () => ({
  ipcMain: {
    handle: (
      channel: string,
      handler: (event: unknown, ...args: unknown[]) => unknown,
    ) => {
      electronStub.handlers.set(channel, handler);
    },
  },
  BrowserWindow: {
    fromWebContents: () => ({ setTitleBarOverlay: electronStub.setTitleBarOverlay }),
  },
  app: {
    getName: () => 'SecurePass',
    getVersion: () => '0.1.0',
    getPath: () => electronStub.crashDumpsPath,
  },
  dialog: { showSaveDialog: electronStub.showSaveDialog },
  shell: {
    openPath: electronStub.openPath,
    openExternal: electronStub.openExternal,
  },
}));

const { isTrustedSender, registerIpcHandlers } = await import('@main/ipc');

interface ContextStub {
  vault: {
    exists: () => Promise<boolean>;
    list: () => Promise<unknown[]>;
    status: () => Promise<{ unlocked: boolean }>;
    getSettings: () => Promise<unknown>;
  };
}

function createContext(overrides: Partial<ContextStub['vault']> = {}) {
  const vault = {
    exists: vi.fn(async () => true),
    list: vi.fn(async () => []),
    status: vi.fn(async () => ({
      initialized: true,
      unlocked: true,
      itemCount: 3,
      autoLockAt: null,
    })),
    getSettings: vi.fn(async () => ({
      autoLockTimeoutMinutes: 5,
      clearClipboardSeconds: 30,
    })),
    ...overrides,
  };
  const context = {
    vault,
    paths: { baseDir: 'C:\\data' },
    preferences: {
      read: vi.fn(async () => ({
        theme: 'dark',
        language: 'zh-CN',
        accent: 'indigo',
        generatorPosition: 'top',
      })),
    },
  } as unknown as AppContext;
  return { context, vault };
}

const mainFrame = { url: 'file:///app/index.html', parent: null };
const sender = { id: 42, mainFrame };
const mainWindow = { isDestroyed: () => false, webContents: sender };
const trustedEvent = { sender, senderFrame: mainFrame };

function invoke(channel: string, event: unknown, ...args: unknown[]) {
  const handler = electronStub.handlers.get(channel);
  if (!handler) throw new Error(`channel not registered: ${channel}`);
  return handler(event, ...args);
}

beforeEach(() => {
  electronStub.handlers.clear();
  electronStub.setTitleBarOverlay.mockClear();
  electronStub.openPath.mockReset();
  electronStub.openPath.mockResolvedValue('');
  electronStub.showSaveDialog.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('isTrustedSender', () => {
  it('accepts only the main frame of the main window', () => {
    expect(
      isTrustedSender(mainWindow as never, sender as never, mainFrame as never),
    ).toBe(true);
    expect(
      isTrustedSender(mainWindow as never, { id: 7 } as never, mainFrame as never),
    ).toBe(false);
    expect(isTrustedSender(null, sender as never, mainFrame as never)).toBe(false);
    expect(
      isTrustedSender(
        { isDestroyed: () => true, webContents: sender } as never,
        sender as never,
        mainFrame as never,
      ),
    ).toBe(false);
  });

  it('rejects sub frames and callers without a frame', () => {
    // 被注入的 iframe 即便共享同一个 webContents，也不是主框架
    expect(
      isTrustedSender(
        mainWindow as never,
        sender as never,
        {
          url: 'file:///app/index.html',
          parent: mainFrame,
        } as never,
      ),
    ).toBe(false);
    expect(isTrustedSender(mainWindow as never, sender as never, null)).toBe(false);
    expect(isTrustedSender(mainWindow as never, sender as never)).toBe(false);
  });
});

describe('registerIpcHandlers', () => {
  it('rejects calls coming from another webContents', async () => {
    const { context, vault } = createContext();
    registerIpcHandlers(context, () => mainWindow as never);

    const result = await invoke(IPC.vaultExists, {
      sender: { id: 7 },
      senderFrame: mainFrame,
    });

    expect(result).toEqual({
      ok: false,
      error: { code: ErrorCode.UntrustedSender, message: expect.any(String) },
    });
    expect(vault.exists).not.toHaveBeenCalled();
  });

  it('rejects calls coming from a sub frame of the main window', async () => {
    const { context, vault } = createContext();
    registerIpcHandlers(context, () => mainWindow as never);

    const result = await invoke(IPC.vaultExists, {
      sender,
      senderFrame: { url: 'about:blank', parent: mainFrame },
    });

    expect(result).toMatchObject({
      ok: false,
      error: { code: ErrorCode.UntrustedSender },
    });
    expect(vault.exists).not.toHaveBeenCalled();
  });

  it('wraps successful handler results', async () => {
    const { context, vault } = createContext();
    registerIpcHandlers(context, () => mainWindow as never);

    await expect(invoke(IPC.vaultExists, trustedEvent)).resolves.toEqual({
      ok: true,
      data: true,
    });
    expect(vault.exists).toHaveBeenCalledTimes(1);
  });

  it('passes application error codes through unchanged', async () => {
    const { context } = createContext({
      list: vi.fn(async () => {
        throw new AppError(ErrorCode.VaultLocked, '密码库已锁定，请先解锁');
      }),
    });
    registerIpcHandlers(context, () => mainWindow as never);

    const result = (await invoke(IPC.vaultList, trustedEvent)) as {
      ok: boolean;
      error: { code: string };
    };
    expect(result.ok).toBe(false);
    expect(result.error.code).toBe(ErrorCode.VaultLocked);
  });

  it('maps validation and unexpected failures to stable codes', async () => {
    const { context } = createContext();
    registerIpcHandlers(context, () => mainWindow as never);

    const invalid = (await invoke(IPC.vaultGet, trustedEvent, 42)) as {
      ok: boolean;
      error: { code: string };
    };
    expect(invalid.error.code).toBe(ErrorCode.InvalidInput);

    electronStub.openPath.mockResolvedValue('Access is denied');
    const opened = (await invoke(IPC.appOpenDataDir, trustedEvent)) as {
      ok: boolean;
      error: { code: string; message: string };
    };
    expect(opened.ok).toBe(false);
    expect(opened.error.code).toBe(ErrorCode.InvalidInput);
    expect(opened.error.message).toContain('Access is denied');
  });

  it('refuses to restyle the title bar for an untrusted sender', async () => {
    const { context } = createContext();
    registerIpcHandlers(context, () => mainWindow as never);

    await invoke(IPC.windowSyncTitleBar, { sender: { id: 7 } }, { color: '#000' });
    expect(electronStub.setTitleBarOverlay).not.toHaveBeenCalled();

    await invoke(IPC.windowSyncTitleBar, trustedEvent, {
      color: '#15171b',
      symbolColor: '#e6e9ee',
      height: 56,
    });
    expect(electronStub.setTitleBarOverlay).toHaveBeenCalledWith({
      color: '#15171b',
      symbolColor: '#e6e9ee',
      height: 56,
    });
  });

  it('opens only github.com links through the system browser', async () => {
    const { context } = createContext();
    registerIpcHandlers(context, () => mainWindow as never);

    const target = 'https://github.com/example/securepass/releases/tag/v0.2.0';
    await expect(invoke(IPC.appOpenExternal, trustedEvent, target)).resolves.toEqual({
      ok: true,
      data: undefined,
    });
    expect(electronStub.openExternal).toHaveBeenCalledWith(target);

    for (const blocked of [
      'file:///C:/Windows/System32/cmd.exe',
      'https://github.com.evil.example/securepass',
      'http://github.com/example/securepass',
      'not a url',
    ]) {
      const result = (await invoke(IPC.appOpenExternal, trustedEvent, blocked)) as {
        ok: boolean;
        error: { code: string };
      };
      expect(result.ok).toBe(false);
      expect(result.error.code).toBe(ErrorCode.InvalidInput);
    }
    expect(electronStub.openExternal).toHaveBeenCalledTimes(1);
  });
});

describe('diagnostics export', () => {
  it('writes a report without record contents and keeps the file private', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'securepass-diag-'));
    const target = path.join(dir, 'diag.json');
    electronStub.showSaveDialog.mockResolvedValue({ canceled: false, filePath: target });

    const { context } = createContext();
    registerIpcHandlers(context, () => mainWindow as never);

    const result = (await invoke(IPC.appExportDiagnostics, trustedEvent)) as {
      ok: boolean;
      data: { canceled: boolean; path: string | null };
    };

    expect(result.ok).toBe(true);
    expect(result.data).toEqual({ canceled: false, path: target });

    const text = await readFile(target, 'utf8');
    const report = JSON.parse(text) as Record<string, unknown>;
    expect(report.generatedAt).toEqual(expect.any(String));
    expect(report.vault).toEqual({ initialized: true, unlocked: true, itemCount: 3 });
    expect(report.settings).toEqual({
      autoLockTimeoutMinutes: 5,
      clearClipboardSeconds: 30,
    });
    expect(report.preferences).toMatchObject({ theme: 'dark', language: 'zh-CN' });
    expect(report.crashDumps).toEqual([]);
    expect(text).not.toMatch(/masterPassword|"items"|password/i);

    // Windows 不按 POSIX 权限位存 ACL，只有类 Unix 平台能这样断言
    if (process.platform !== 'win32') {
      const mode = (await stat(target)).mode & 0o777;
      expect(mode).toBe(0o600);
    }
    await rm(dir, { recursive: true, force: true });
  });

  it('writes nothing when the user cancels the dialog', async () => {
    electronStub.showSaveDialog.mockResolvedValue({
      canceled: true,
      filePath: undefined,
    });
    const { context } = createContext();
    registerIpcHandlers(context, () => mainWindow as never);

    const result = (await invoke(IPC.appExportDiagnostics, trustedEvent)) as {
      ok: boolean;
      data: { canceled: boolean; path: string | null };
    };

    expect(result.data).toEqual({ canceled: true, path: null });
  });
});
