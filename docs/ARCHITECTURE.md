# 架构设计

## 目标与边界

SecurePass 是单机、离线优先的桌面密码管理工具。首版不包含团队共享、远程账户、云同步、浏览器扩展
和网站自动填充。密码库需要还原原文，因此业务密码采用可解密的认证加密，而不是单向哈希。

## 进程边界

```
渲染进程 (React)
  └─ window.securepass (preload 桥)
       └─ IPC (类型化请求/响应)
            └─ 主进程
                 ├─ CryptoService    密钥派生与加解密
                 ├─ VaultService     解锁会话、CRUD、设置
                 ├─ StorageService   原子写入、版本校验、锁文件
                 ├─ BackupService    加密备份导出与恢复
                 ├─ PasswordService  安全随机生成与强度估算
                 └─ ClipboardService 复制与条件清理
```

安全密钥、数据密钥、明文密码和文件读写全部留在主进程。渲染进程只能通过 `SecurePassApi` 暴露的
固定方法访问数据，不能直接读取密码库文件或任意调用 Node/Electron API。

窗口启用 `contextIsolation`、关闭 `nodeIntegration`，开启 `sandbox`，并通过 CSP 限制脚本与网络来源。

## 模块职责

| 模块                                    | 职责                                                |
| --------------------------------------- | --------------------------------------------------- |
| `src/main/services/crypto.service.ts`   | Argon2id 派生、AES-256-GCM 封装、vault 文件结构校验 |
| `src/main/services/storage.service.ts`  | 原子写入、上一版本备份、单写者锁文件                |
| `src/main/services/vault.service.ts`    | 会话状态、自动锁定、记录校验、CRUD、改主密码、恢复  |
| `src/main/services/backup.service.ts`   | 保存/打开对话框、备份读写与错误处理                 |
| `src/main/services/password.service.ts` | 无偏随机生成、字符规则校验、强度估算                |
| `src/main/ipc/index.ts`                 | IPC 路由、参数校验、错误序列化                      |
| `src/preload/index.ts`                  | 上下文隔离桥与结果解包                              |
| `src/renderer/**`                       | 界面、状态管理、交互流程                            |
| `src/shared/**`                         | 类型、常量与错误码                                  |

## 密钥流程

```
主密码
  └─ Argon2id(参数 + 随机盐) ─→ KEK（密钥加密密钥，仅驻留内存）
        └─ 解密 wrappedDataKey ─→ 随机 DEK（数据密钥，仅驻留内存）
              ├─ 解密 payload ─→ VaultPayload（记录与设置）
              └─ 加密 payload
```

- 每个密码库独立随机盐；KDF 参数与格式版本一并保存。
- 主密码不落盘、不写入日志、不作为加密密钥直接使用。
- 改主密码时重新派生 KEK，并用新 KEK 重新封装同一个 DEK，然后原子替换文件。
- 旧备份保留旧主密码的解锁语义，修改主密码不会撤销对旧备份的访问。

## 文件格式 (v1)

密码库和备份都是 UTF-8 JSON 文件：

```json
{
  "magic": "SECUREPASS",
  "formatVersion": 1,
  "vaultId": "uuid",
  "kdf": {
    "algorithm": "argon2id",
    "salt": "base64",
    "iterations": 3,
    "memorySizeKiB": 65536,
    "parallelism": 4,
    "hashLength": 32
  },
  "wrappedDataKey": {
    "algorithm": "aes-256-gcm",
    "iv": "...",
    "ciphertext": "...",
    "authTag": "..."
  },
  "payload": {
    "algorithm": "aes-256-gcm",
    "iv": "...",
    "ciphertext": "...",
    "authTag": "..."
  },
  "createdAt": 0,
  "updatedAt": 0
}
```

AAD 固定为 `securepass:v1:data-key` 与 `securepass:v1:payload`，防止密文块被互换。

## 可靠性设计

- 写入流程：写临时文件 → `fsync` → 备份当前文件 → 原子重命名替换正式文件。
- 中断或写入失败时，正式文件保持旧版本，`.bak` 保留上一完整版本。
- 锁文件保存 PID；持有者每 15 秒用 `utimes` 刷新 mtime 作为心跳。
  判定规则：持有者进程存活即认为锁有效（与持有多久无关）；只有进程已退出，
  或心跳停滞超过 60 秒（卡死 / PID 复用）才回收，避免长会话被第二个进程抢占后双写。
- 自动锁定按「系统空闲（`powerMonitor.getSystemIdleTime`）与窗口失焦时长取较大者」计算，
  每 5 秒评估一次；纯界面操作（生成器、编辑器打字）同样会续期。
- 解锁时校验负载结构：缺失/重复的 `id` 与非法时间戳会被补齐并立即写回，
  旧版本遗留在加密负载里的 `theme` / `language` 字段会被丢弃。
- 恢复流程先检查文件大小（空文件与 >32 MB 直接拒绝），再验证主密码与文件完整性，然后复制当前库为
  `pre-restore` 加密副本，最后原子替换；替换失败时旧库保持原样。
- 密码库内容在解锁后常驻内存结束前一直可用，锁定或退出时释放引用并清零可用 Buffer。
- 锁库与剪贴板联动：`attachLockHandlers`（`src/main/app-context.ts`）在创建上下文时注册
  `vault.onLocked(() => clipboard.clearIfStillOwned())`，手动锁定、自动锁定、系统锁屏与休眠
  共用这一条清理路径。

## 安全加固

- 渲染进程：`contextIsolation` + `sandbox` + 禁用 `nodeIntegration`；`index.html` 用 meta CSP
  兜底，开发服务器响应另由 `webRequest.onHeadersReceived` 下发同样的策略（禁止
  `object-src` / `base-uri` / 表单提交 / 被嵌入）。
- `will-navigate` 只允许开发模式下同源跳转；其它 webContents 的 `setWindowOpenHandler`
  一律 `deny`，外部链接交给系统浏览器。
- 权限请求与权限检查双重拒绝（`setPermissionRequestHandler` + `setPermissionCheckHandler`）；
  禁止 `<webview>` 挂载。
- 所有 IPC 通道在处理前校验来源：`event.sender` 必须是主窗口的 `webContents`，且
  `event.senderFrame` 必须是该 webContents 的主框架（子框架、无框架一律拒绝），不匹配则返回
  `UNTRUSTED_SENDER` 并记录日志。
- 解密时先校验 IV / 认证标签长度：结构损坏报 `CORRUPTED_VAULT`，不再伪装成「主密码错误」。
- 从文件读到的 Argon2id 参数先做范围校验（迭代 1–10、内存 1 MiB–256 MiB、并行度 1–8、
  输出 16–64 字节、盐 8–64 字节），超范围以 `UNSUPPORTED_FORMAT` 在派生之前拒绝。
- 日志写入 `userData/logs/main.log`（超过 512 KB 轮转为 `main.log.1`），只记录事件与错误码；
  结构化字段与异常 message/stack 共用同一套脱敏（键名匹配 + 抹掉长度 ≥40 的 base64 串）。
- 崩溃转储：`crashReporter.start({ uploadToServer: false })`，转储只写本机
  `app.getPath('crashDumps')`；没有任何上报端点。
- 诊断包：`src/main/services/diagnostics.service.ts` 的 `buildDiagnosticsReport` 只接受
  「版本 + 计数 + 非敏感设置 + 日志尾部 + 转储文件名」这些字段，类型里没有记录内容与密码，
  所以不会因为漏写过滤而带出明文；导出动作本身由 `IPC.appExportDiagnostics` 打开系统保存对话框完成。

## 渲染层数据流

- `auth.store`：初始化、创建、解锁、锁定状态。
- `vault.store`：摘要列表、加载、CRUD、派生搜索过滤（不搜索密码字段）。
- `vault-gate.store`：**按需解锁**门控——生成器「保存」等需要写密码库的操作会弹出主密码对话框。
- `settings.store`：保险库设置（自动锁定、剪贴板，需解锁）与界面偏好（主题、语言，始终可读写）。

### 鉴权模型（按需解锁）

启动即进入「工作台」，密码生成器可直接使用；只有涉及密码库的功能才需要主密码：

```
启动 → 工作台（生成器可用，密码库区块显示「解锁 / 创建」）
        ├─ 生成、复制                → 不需要解锁
        ├─ 密码库区块内查看/编辑/搜索 → 在区块内解锁
        └─ 生成器「保存到密码库」     → 弹出解锁对话框，成功后继续保存
```

因此界面偏好（主题/语言）必须独立于加密负载：它们保存在 userData 目录下的明文
`ui-preferences.json`（仅主题与语言，无任何机密数据）。

主进程锁定后仍通过 `event:locked` 通知所有窗口，渲染层丢弃列表，密码库区块回到解锁态；
生成器与界面偏好不受影响。

## 后续扩展点

- 界面布局偏好：生成器区块位置可切换（上方 / 左侧 / 右侧）与自定义主题
- 数据导入/导出（CSV、其他密码管理器）
- 重复密码检查与密码历史
- 生物识别解锁适配层
- 多设备端到端加密同步（需要独立的密钥协商设计）
- 自动更新与跨平台签名/公证
