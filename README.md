# SecurePass

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Tests](https://img.shields.io/badge/tests-233%20passing-brightgreen.svg)](docs/TEST-REPORT.zh-CN.md)
[![Coverage](https://img.shields.io/badge/coverage-86%25-brightgreen.svg)](docs/TEST-REPORT.zh-CN.md)

**English** ｜ [简体中文](#简体中文)

---

## English

SecurePass is an offline, cross-platform desktop password generator and encrypted local vault, built
with Electron, React, TypeScript and Vite.

### Screenshots

| Workbench                                                        | Settings                                   |
| ---------------------------------------------------------------- | ------------------------------------------ |
| ![Workbench with generator and vault](docs/images/workbench.png) | ![Settings page](docs/images/settings.png) |

Both screenshots come from the packaged Windows build (dark theme, default accent colour) with a few
throwaway records created for the occasion.

### Download

Prebuilt installers are attached to every [release](https://github.com/Hakhivili/SecurePass/releases)
(`v0.1.0` and later):

| Platform | Artifact                                        | Status                     |
| -------- | ----------------------------------------------- | -------------------------- |
| Windows  | `SecurePass-<version>-win-x64.exe` (NSIS)       | Available since `v0.1.0`   |
| macOS    | `SecurePass-<version>-<arch>.dmg` / `.zip`      | Planned, not validated yet |
| Linux    | `SecurePass-<version>-<arch>.AppImage` / `.deb` | Planned, not validated yet |

Only Windows x64 is published for now; macOS and Linux builds return once they have been validated on
real machines. Windows code signing is provided by the [SignPath Foundation](https://signpath.org/);
the first releases are still unsigned, so SmartScreen asks for confirmation and signed builds start
once the application has been approved. Each release ships a `SHA256SUMS.txt` — please verify your
download against it.

### Features

- **Unlock on demand**: the generator works right after launch; the master password is only required
  for vault actions (view / save / edit)
- Single workbench page: generator and vault side by side (layout is configurable)
- Cryptographically secure random password generation (8-20 characters) with configurable character
  classes, ambiguous-character exclusion, strength meter and entropy estimate
- Local encrypted vault with CRUD, search, category filter, tags, favorites and undoable delete
- Duplicate-entry warning before saving the same site/account twice
- Argon2id key derivation and AES-256-GCM authenticated encryption
- Idle-aware auto locking (system idle time + window focus), system lock/suspend locking and
  clipboard auto-clear
- Encrypted backup export and replace-with-rollback restore
- Dark / light / follow-system theme, six accent presets and Chinese/English UI
- Keyboard shortcuts (`Ctrl/Cmd + N` new record, `+ F` search, `+ L` lock) and screen-reader labels
- No network calls, no telemetry and no plaintext export by default

### Requirements

- Node.js >= 18.18
- npm >= 9

### Running

**Desktop mode (recommended for daily use)** — builds and starts the desktop app from local files,
with **no local server involved**:

```bash
npm install
npm run start        # same as: npm run build && electron .
```

Use `npm run start:built` if you already built, or run the packaged app at
`release/win-unpacked/SecurePass.exe`.

**Development mode (hot reload)** — runs the Vite dev server together with Electron:

```bash
npm run dev
```

> The dev server is bound explicitly to `127.0.0.1:5173` (IPv4) because on Windows `localhost` may
> resolve to `::1`, which shows up as "cannot connect to localhost". If it still fails, use the
> desktop mode above.

Quality checks:

```bash
npm run typecheck
npm run lint
npm run format:check
npm test              # 40 files / 233 tests
npm run test:coverage # thresholds: 78 / 85 / 78 / 78
npm run build
```

Packaging:

```bash
npm run package       # installer for the current platform
npm run package:dir   # unpacked directory only, fastest smoke test
```

Builds are not code-signed; Windows SmartScreen and macOS Gatekeeper will ask for confirmation the
first time the app runs. Compare the download against the `SHA256SUMS.txt` published with each
release.

### Project Layout

```
src/
  main/        Electron main process: security, storage, backup, IPC
  preload/     Context-isolated bridge exposed as window.securepass
  renderer/    React UI, Zustand stores and renderer helpers
  shared/      Types, constants and error codes shared by all processes
tools/         Icon, SBOM, preflight, third-party notice and end-to-end smoke scripts
```

### Documentation

| Document                                                         | Content                                                               |
| ---------------------------------------------------------------- | --------------------------------------------------------------------- |
| [docs/USER-GUIDE.zh-CN.md](docs/USER-GUIDE.zh-CN.md)             | 用户手册：安装、首次使用、备份、常见问题                              |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)                     | Process model, auth lifecycle, extension points                       |
| [docs/API.md](docs/API.md)                                       | IPC surface                                                           |
| [docs/DEPLOYMENT-NOTES.zh-CN.md](docs/DEPLOYMENT-NOTES.zh-CN.md) | 开发环境、常用命令、打包与排障                                        |
| [docs/RELEASING.zh-CN.md](docs/RELEASING.zh-CN.md)               | 版本号、变更日志与发布流程                                            |
| [docs/TEST-REPORT.zh-CN.md](docs/TEST-REPORT.zh-CN.md)           | 验收项、测试与覆盖率情况                                              |
| [docs/ROADMAP.zh-CN.md](docs/ROADMAP.zh-CN.md)                   | 三个里程碑（M1 自用可开源 → M2 日常全覆盖 → M3 商业级）与明确不做的事 |
| [PRIVACY.md](PRIVACY.md)                                         | Privacy policy: the only network request and log redaction            |
| [SECURITY.md](SECURITY.md)                                       | Threat model, crypto parameters, how to report a vulnerability        |
| [docs/MAINTENANCE.zh-CN.md](docs/MAINTENANCE.zh-CN.md)           | 永久开源承诺、维护状态与安全支持窗口                                  |
| [docs/REPOSITORY-SETUP.zh-CN.md](docs/REPOSITORY-SETUP.zh-CN.md) | 标签、里程碑、分支保护与安全设置（只能在网页上做的部分）              |
| [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)                 | Licenses of bundled dependencies                                      |

### Vault Location

The vault is stored outside the repository in the Electron user data directory:

- Windows: `%APPDATA%/SecurePass/vault.securepass`
- macOS: `~/Library/Application Support/SecurePass/vault.securepass`
- Linux: `~/.config/SecurePass/vault.securepass`

---

## 简体中文

[English](#english) ｜ **简体中文**

### 它是干什么的

SecurePass 是个离线密码管理器。记录全部存在你自己电脑上的一个加密文件里：没有服务器，没有账号，
不上传，也不统计你用了几次。生成器打开就能用，密码库要输主密码才开。

先把现在**做不到**的事说明白：不能同步、没有浏览器插件、导不进别的管理器的数据、没有两步验证码、
没有恢复码。主密码忘了就是真忘了——我手上没有你任何数据，也就没法替你找回。

界面长这样（深色主题、默认强调色；里面的记录是临时编的）：

| 工作台                                               | 设置                                |
| ---------------------------------------------------- | ----------------------------------- |
| ![工作台：生成器与密码库](docs/images/workbench.png) | ![设置页](docs/images/settings.png) |

### 下载和安装

安装包放在 [Releases](https://github.com/Hakhivili/SecurePass/releases) 里。目前只有 Windows x64；
macOS 和 Linux 的构建还没在真机上跑通，验完再放出来。

装的时候 Windows 会拦一下，提示「未知发布者」。原因是安装包还没签名——签名申请已经交给
[SignPath Foundation](https://signpath.org/)，批下来之后的新版本就没这个提示。现在想装，
点「更多信息 → 仍要运行」就行。

下载完顺手对一下哈希，发布页里有 `SHA256SUMS.txt`：

```powershell
Get-FileHash .\SecurePass-0.1.1-win-x64.exe -Algorithm SHA256
```

### 装机后能做的事

- **生成密码**：8–20 位，字符类型随便勾，也能排除 `0O1lI` 这种一眼看错的；强度、熵值和改进建议
  直接显示在下面
- **存记录**：名称、账号、密码、网址、分类、标签、备注、收藏都有；能搜、能按分类筛、删错了 8 秒内
  能撤销
- **重复提醒**：同一个站点同一个账号再存一遍，会先问你一句
- **锁**：不用的时候自动锁（看系统空闲和窗口焦点），锁屏或休眠立即锁；锁库时顺手把应用自己放进
  剪贴板的内容清掉，你后来复制的东西不动
- **备份**：导出的是加密快照，恢复前再确认一次，并且保留一份恢复前的副本
- **界面**：浅色、深色、跟随系统，六种强调色，中英双语，窗口大小位置会记住
- **键盘**：`Ctrl/Cmd + N` 新建，`+ F` 搜索，`+ L` 锁库
- **联网**：只有你点「检查更新」时才发一次请求，其他时间完全离线

### 自己编译

需要 Node.js 18.18 以上。

```bash
npm install
npm run start    # 构建后直接开桌面版，不起本地服务器
```

改代码想热更新就用 `npm run dev`。它把开发服务器绑在 `127.0.0.1:5173`，因为 Windows 上 `localhost`
有时会解析成 `::1`，那样会看到一句「无法连接到 localhost」。

跑一遍检查：

```bash
npm run typecheck
npm run lint
npm run format:check
npm test
npm run test:coverage
```

打包：

```bash
npm run package      # 当前平台的安装包
npm run package:dir  # 只出解包目录，冒烟最快
```

### 代码结构

```
src/main       Electron 主进程：安全策略、存储、加密、备份、IPC
src/preload    预加载桥，暴露成 window.securepass
src/renderer   React 界面、状态管理与工具函数
src/shared     三个进程共用的类型、常量、错误码
tools/         图标生成、SBOM、发布自检、第三方许可汇总、真实产物冒烟脚本
```

### 数据放在哪

- Windows：`%APPDATA%\SecurePass\vault.securepass`
- macOS：`~/Library/Application Support/SecurePass/vault.securepass`
- Linux：`~/.config/SecurePass/vault.securepass`

卸载不会删这个目录。想彻底清干净，先备份再手动删。

文档都在 `docs/` 里：用户手册、架构说明、IPC 接口、发布流程、三个里程碑，以及一份只在网页上
点几下才能完成的仓库设置清单（标签、里程碑、分支保护）。

### 许可与免责

MIT。软件按现状提供，不附带任何担保。主密码请自己保管好：没有找回机制，加密备份也只能用在创建它
时的那把主密码解开。
