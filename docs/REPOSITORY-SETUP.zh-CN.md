# 仓库设置清单

这份文档记录那些只能在 GitHub 网页上点几下、脚本改不了的东西。做完一项勾一项，别的地方不用重复。

## 1. 标签（Labels）

默认标签可以留着，另外补下面这些。名称和颜色按表填，描述直接复制。

| 名称               | 颜色      | 描述                                       |
| ------------------ | --------- | ------------------------------------------ |
| `good first issue` | `#7057ff` | 适合第一次参与，改动范围小、有明确验收标准 |
| `help wanted`      | `#008672` | 想要外部帮助，思路已经在 issue 里写清楚    |
| `security`         | `#d73a4a` | 安全相关，走 Security Advisories 时打这个  |
| `bug`              | `#d73a4a` | 行为与文档或预期不符                       |
| `enhancement`      | `#a2eeef` | 新功能或改进                               |
| `documentation`    | `#0075ca` | 只改文档                                   |
| `dependencies`     | `#0366d6` | 依赖升级（Dependabot 自动打）              |
| `tests`            | `#fbca04` | 测试相关                                   |
| `release`          | `#5319e7` | 与发版、打包、签名有关                     |
| `blocked`          | `#b60205` | 等外部条件（签名、上游修复、真机验证）     |

## 2. 里程碑（Milestones）

名称与 `docs/ROADMAP.zh-CN.md` 对齐，描述写清交付标准，别写「改进体验」这种没法验收的话。

| 里程碑         | 状态   | 描述                                                         |
| -------------- | ------ | ------------------------------------------------------------ |
| `v0.1.x`       | 已关闭 | 首个公开版本及其修补：加密库、生成器、备份、测试与发布流水线 |
| `v0.2.0`（M1） | 进行中 | 敢发给别人也敢公开：签名、SBOM、诊断包、发布清单、文档与截图 |
| `v0.3.0`（M2） | 待开   | 日常够用：导入、口令短语、密码历史、TOTP、搜索与健康检查     |
| `v0.4.0`（M2） | 待开   | 日常全覆盖：批量整理、更多导入格式、可用性细节               |
| `v0.5.0`（M3） | 待开   | 质量可度量：视觉回归、E2E 进 CI、性能预算                    |
| `v1.0.0`（M3） | 待开   | 三平台验收、可复现构建、兼容矩阵与安全公告流程               |

## 3. 分支保护（Rulesets）

`Settings → Rules → New ruleset → New branch ruleset`：

- 目标分支：`main`
- 勾选 **Restrict deletions**、**Block force pushes**
- 勾选 **Require a pull request before merging**（可以允许自己直推，但要留一条「紧急时可绕过」的说明）
- 勾选 **Require status checks to pass**，把 `check (windows-latest)`、`check (ubuntu-latest)`、
  `check (macos-latest)`、`package-smoke` 加进必需项
- 不建议强制 linear history：本项目允许合并提交，方便回滚

## 4. 安全设置

`Settings → Code security`：

- **Private vulnerability reporting**：打开。`SECURITY.md` 里写的渠道就是它
- **Dependabot alerts** 与 **Dependabot security updates**：打开
- **Secret scanning** 与 **Push protection**：打开
- **CodeQL**：可选。目前代码量小，`npm audit` 加人工审查够用；要开就选 `javascript-typescript` 默认查询

## 5. 仓库信息

- **Topics**：`password-manager`、`electron`、`typescript`、`encryption`、`offline`、`argon2`、`aes-gcm`、`privacy`
- **Description**：`Offline, open-source password manager — generator plus one encrypted local vault, no account, no telemetry.`
- **Website**：留空，或指向 Releases 页

## 6. Actions 与发布

- `Settings → Actions → General`：Workflow permissions 选 **Read and write**（Release 工作流建 release、
  传资产要用）。**已于 2026-12-07 设置**：此前是 Read，导致 `v0.1.2` 的 publish 步骤报
  `403 Resource not accessible by integration`；改后可自动发布，回归记录见 `CHANGELOG.md`。
- 发布流程见 `docs/RELEASING.zh-CN.md`；发版前先跑 `node tools/preflight.mjs --tag vX.Y.Z`
- 签名通过后，把 SignPath 的 `organization-id`、`project-slug`、`signing-policy-slug` 与
  `SIGNPATH_API_TOKEN` 填进 `release.yml` 里预留的位置，具体步骤见 `docs/SIGNING.zh-CN.md` §8

## 7. 做完之后

上面几项完成后，M1（0.2.0）就只剩签名这一项外部依赖。签名没批下来也可以发版：安装包未签名，
Release 说明里写清 SmartScreen 提示，同时给出 `SHA256SUMS.txt` 供核对。
