# 发布流程（Release）

本文说明如何把一次改动发布成 GitHub Release。发布由 `.github/workflows/release.yml` 自动完成，人工只需三步。

---

## 1. 准备版本

1. 确认 `package.json` 的 `version` 与 `CHANGELOG.md` 的条目一致（如 `0.1.0`）。
2. 把 `CHANGELOG.md` 的 `[Unreleased]` 段改名为 `[x.y.z] - YYYY-MM-DD`，并在顶部新建空的 `[Unreleased]`。
3. 跑一遍完整门禁：

   ```bash
   npm run format:check
   npm run typecheck
   npm run lint
   npm run test:coverage
   npm run build
   ```

4. 跑发布前自检：`node tools/preflight.mjs --tag vX.Y.Z`（检查版本号、CHANGELOG、发布说明、
   图标、仓库 slug、锁文件是否同步，工作区是否干净；退出码非 0 就别往下走）；
5. 提交：`git commit -am "chore(release): vX.Y.Z"`。

## 2. 打标签

```bash
git tag -a v0.1.0 -m "SecurePass v0.1.0"
git push origin main --follow-tags
```

推送 `v*` 标签会触发发布工作流。

## 3. 工作流做了什么

`.github/workflows/release.yml` 触发后会：

1. 在 `windows-latest` 上执行 `npm ci` → `npm pkg set version=<tag 去掉 v>` → `npm run package`
   （macOS / Linux 尚未真机验证，暂时只发 Windows 产物；恢复方法见工作流里的注释）；
2. 删除 `*-unpacked` 目录与 `.blockmap`，把安装包上传为构建产物；
3. 生成 `sbom.cdx.json`（CycloneDX 1.5，列出发行版实际包含的运行时依赖）并合并产物，
   生成 `SHA256SUMS.txt`；
4. 用 `gh release create` 创建 Release 并上传全部文件：如果存在
   `docs/release-notes/<tag>.md`（例如 `docs/release-notes/v0.1.0.md`），就用它作为发布说明，
   否则由 GitHub 依据提交自动生成。

> 发布说明里请写清：是否已签名、`SHA256SUMS.txt` 的校验方法、以及本版本不提供的平台。

也可在 Actions 页面手动触发（`workflow_dispatch`），输入版本号。

### 3.1 签名（可选）

工作流里已内置「Prepare signing material」与「Verify signature」两步：只要配置了对应 secrets
就会自动签名并校验，没配置则自动跳过、产物与未签名构建完全一致。完整方案（自签名、OV/EV、
Azure Trusted Signing、macOS 公证）见 **`docs/SIGNING.zh-CN.md`**。

| Secret                                                       | 平台    | 用途              |
| ------------------------------------------------------------ | ------- | ----------------- |
| `WINDOWS_CERT_PFX_BASE64` / `WINDOWS_CERT_PASSWORD`          | Windows | Authenticode 签名 |
| `MAC_CERT_PFX_BASE64` / `MAC_CERT_PASSWORD`                  | macOS   | Developer ID 签名 |
| `APPLE_ID` / `APPLE_APP_SPECIFIC_PASSWORD` / `APPLE_TEAM_ID` | macOS   | 公证（notarize）  |

证书文件本身也在 `.gitignore` 里（`*.pfx`、`*.p12`、`*.base64`），不要提交。

## 4. 发布后核对

- [ ] Release 页面包含 Windows 安装包（macOS / Linux 待真机验证后加回矩阵）、`SHA256SUMS.txt` 与 `sbom.cdx.json`；
- [ ] 在 Windows 上实际安装一次，确认窗口、图标、版本信息（`属性 → 详细信息`）正确；
- [ ] 已签名时确认签名有效：
      `Get-AuthenticodeSignature .\SecurePass-0.1.0-win-x64.exe`（`Status` 应为 `Valid`）；
- [ ] Release 说明中写明「构建未签名 / 已签名（主体名）」与「macOS / Linux 未经真机实测」（若确实未实测）；
- [ ] 本地下载后核对哈希：

  ```powershell
  Get-FileHash .\SecurePass-0.1.0-win-x64.exe -Algorithm SHA256
  ```

## 4.1 常见问题：发布工作流报 403

现象：`Package` 成功，`Publish release` 在 `Create or update GitHub release` 一步失败，日志里是

```
HTTP 403: Resource not accessible by integration
```

原因是仓库把 `GITHUB_TOKEN` 降级成了只读：`Settings → Actions → General → Workflow permissions`
选的是 _Read repository contents_，工作流里写的 `permissions: contents: write` 会被压掉。

两种处理方式，任选一种：

- 把上面那项改成 **Read and write**（本仓库已于 2026-12-07 改好，`v0.1.2` 之后走的是自动发布）；
- 或者建一个只有 `contents: write` 的细粒度 PAT，存成 `RELEASE_TOKEN` secret，再把工作流里的
  `GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}` 换成 `${{ secrets.RELEASE_TOKEN }}`。

临时救急：从上一次失败的 run 里下载 `dist-windows-latest` artifact，里面的 exe 与
`sbom.cdx.json` 就是可用产物，补一个 `SHA256SUMS.txt`（`sha256sum` 的格式：小写哈希、两个空格、
文件名）后手工建 release 并上传。

## 5. 版本号约定

采用语义化版本：

| 变更类型                       | 版本位 | 示例         |
| ------------------------------ | ------ | ------------ |
| 不兼容的接口/数据格式变更      | major  | 1.0.0        |
| 向下兼容的新功能               | minor  | 0.2.0、0.5.0 |
| 向下兼容的修复、文档、依赖更新 | patch  | 0.1.1        |

`0.x` 阶段仍可能有破坏性变更，此时在 `CHANGELOG.md` 的 `Changed`/`Removed` 段显式说明迁移方式。

## 6. 数据格式兼容性

密码库文件包含 `formatVersion`（当前为 1）。修改加密负载结构时必须：

1. 递增 `PAYLOAD_SCHEMA_VERSION`（`src/shared/constants.ts`）；
2. 在 `vault.service.ts` 的 `validatePayload` / `repairItems` / `normalizeSettings` 中提供向后兼容的修补；
3. 在 `tests/unit/payload-integrity.test.ts` 增加旧格式用例；
4. 在 `CHANGELOG.md` 与 `docs/ARCHITECTURE.md` 记录迁移行为。
