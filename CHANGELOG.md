# Changelog

All notable changes to this project are documented in this file.

## [Unreleased]

### Fixed

- The SBOM step failed on `windows-latest` because PowerShell treats `$RUNNER_TEMP` as an empty
  variable; the workflow now uses `${{ runner.temp }}`, which every shell expands.
- Releases could not be published automatically: the repository capped `GITHUB_TOKEN` at read-only,
  so `gh release create` returned `403 Resource not accessible by integration`. Workflow permissions
  are now read-write and the release pipeline completes without manual steps.

### Changed

- Dependabot opens at most four npm PRs and two Actions PRs, and skips major bumps for Electron,
  React, React DOM, jsdom, `@types/node` and TypeScript — nine stale PRs had filled the CI queue and
  got a macOS job cancelled after fifteen minutes of waiting.

## [0.1.2] - 2026-12-07

### Added

- Clipboard settings now say plainly that Windows clipboard history (Win+V) and cloud sync keep
  their own copy, so the auto-clear timer only covers what the app itself put there. We tried marking
  the copy as "do not record" through the Windows clipboard formats; Electron replaces the clipboard
  on `writeBuffer`, which wiped the text, so it is a documented limitation instead of a half-working
  switch.
- Editing an existing record shows a note that only the local record changes; the account on the
  website does not follow along.
- `tools/generate-sbom.mjs` writes a CycloneDX 1.5 SBOM of the runtime dependencies; CI runs it on
  every push and the release workflow attaches `sbom.cdx.json` to the published assets.
- `tools/preflight.mjs` checks the version, changelog entry, release notes, icons, repository slug,
  lockfile and working tree before tagging, so the release steps no longer rely on memory.
- Crash reporting now writes local dumps only (`uploadToServer: false`), and Settings → About can
  export a diagnostics bundle: runtime versions, data-folder path, non-secret settings, the last 200
  log lines and the list of crash-dump files. Record contents and the master password are not part of
  the bundle, and nothing is uploaded when exporting.
- README now shows two screenshots (`docs/images/workbench.png`, `docs/images/settings.png`) captured
  from the packaged Windows build with throwaway sample records.
- `docs/REPOSITORY-SETUP.zh-CN.md` lists the labels, milestones, branch protection and security
  settings that only exist in the GitHub web UI.

## [0.1.1] - 2026-12-03

### Added

- Single-page workbench: the generator is usable without unlocking, the vault unlocks on demand.
- Custom title bar with theme-aware colors, settings entry and window state persistence.
- Design tokens for light/dark themes, six accent presets and a configurable generator position.
- Duplicate-record warning before saving the same site/account twice.
- Undoable delete, category filter, auto-lock countdown and an "About" panel (version, runtime,
  data directory).
- Keyboard shortcuts (`Ctrl/Cmd + N/F/L`) and screen-reader labels for icon-only actions.
- Error boundary for the renderer plus `render-process-gone` recovery in the main process.
- IPC sender validation: every channel rejects callers that are not the main window
  (`UNTRUSTED_SENDER`), and only the main frame of that window is accepted.
- Content Security Policy is also served as a response header for the dev server, navigation is
  restricted to the dev origin, and permission checks are denied outright.
- File logging in `userData/logs/main.log` with 512 KB rotation and redaction of secret fields.
- Coverage reporting (`@vitest/coverage-v8`) with thresholds, and CI now runs `test:coverage`.
- Renderer unit tests for IPC error mapping, UI preference caching, hotkeys, theme application and
  the unlock gate store.
- Component rendering tests (`tests/unit/renderer/components/`, 50 cases): generator, vault panel,
  editor, record detail, create/unlock panel, settings, duplicate guard, error boundary, title bar
  and workbench. Coverage thresholds raised to 78/85/78/78 (statements/branches/functions/lines).
- Root `SECURITY.md`, `THIRD-PARTY-NOTICES.md` and `docs/USER-GUIDE.zh-CN.md`.
- Application icon, NSIS installer metadata and a `package-smoke` CI job.
- `docs/DEPLOYMENT-NOTES.zh-CN.md` rewritten as a generic development/build guide (no machine-specific
  paths), plus `docs/RELEASING.zh-CN.md`, a pull-request template and `tools/set-repo.mjs`.
- `tools/e2e-smoke.mjs`: end-to-end smoke run against the packaged executable over the DevTools
  protocol (create vault, add record, duplicate warning, delete/undo, lock and unlock). It only acts
  on visible antd layers, so a closed-but-retained modal can no longer swallow the input.
- `docs/SIGNING.zh-CN.md` plus signing-ready build configuration: `win.signtoolOptions` with an
  RFC3161 timestamp server, macOS hardened runtime, and a `release.yml` step that signs and verifies
  the artifacts as soon as the certificate secrets are configured (unsigned builds are unchanged).
- Key-derivation parameters read from a vault file are validated against supported ranges before
  Argon2id runs, so a crafted file cannot request gigabytes of memory (`UNSUPPORTED_FORMAT`).
- Backup restore refuses empty files and files above 32 MB before reading them into memory.
- Locking now also clears the clipboard content that the app itself copied, for manual locking,
  auto locking and system lock/suspend alike.
- Manual update check (`app.checkUpdate` / `app.openExternal`): the About panel can query the public
  GitHub release API once, only when the user clicks, and open the release page in the system
  browser. Links are restricted to `https://github.com`, the repository slug comes from
  `REPOSITORY_SLUG`, and an unconfigured slug fails fast instead of contacting an unknown host.
- `docs/PRIVACY.zh-CN.md` (the only network call is the manual update check, plus log redaction),
  `docs/MAINTENANCE.zh-CN.md` (permanent MIT, DCO instead of CLA, 12-month security window) and
  `docs/ROADMAP.zh-CN.md` (three milestones: M1 shared-ready personal manager, M2 full day-to-day
  coverage, M3 commercial-grade, and what this project will never do).
- Dependabot configuration for npm and GitHub Actions, with Electron major updates excluded so the
  yearly upgrade stays deliberate.
- `PRIVACY.md` (English) at the repository root for the SignPath application, and `docs/release-notes/`
  is tracked again, so published releases can carry the intended notes instead of auto-generated text.
- `README.md` is now bilingual in a single file; `README_CN.md` was folded into it and the Chinese
  half was rewritten in plain language.

### Fixed

- The vault lock reported a live session as stale after 30 seconds; it now relies on a 15-second
  heartbeat and a 60-second staleness window, and is only reclaimed when the owner process is gone.
- Auto locking now follows system idle time and window focus instead of vault IPC calls only, and
  idle time measured before unlocking can no longer lock a freshly opened session.
- Vault payloads with missing or duplicated record ids and invalid timestamps are repaired on load.
- Closing the editor discards unsaved input; it now asks for confirmation first, and opening an
  existing record no longer counts as an unsaved change.
- Restoring a backup overwrote the vault without confirmation; it now asks and keeps a
  `pre-restore` copy.
- Edits no longer clear `lastUsed`, a failed save no longer wipes the editor, and the generated
  password no longer flickers from out-of-order generator responses.
- `{placeholder}` values in translated strings were rendered literally in some views.
- A truncated IV or authentication tag is reported as `CORRUPTED_VAULT` instead of a wrong master
  password.
- Error messages and stack traces written to the log file now go through the same redaction as
  structured fields, so secrets carried inside an exception cannot reach the disk.
- The auto-lock countdown sat at "1 minute" for the whole last minute; below 60 seconds it now counts
  down in seconds.
- Window state is written atomically (`*.tmp` plus rename), so an interrupted write keeps the previous
  file instead of truncating it.
- UI preference updates are serialized, so changing the theme and the language at the same time no
  longer loses one of them.
- The duplicate-entry check reads the freshly loaded list instead of a stale closure value, so the
  first save after unlocking is compared against the current records.

### Changed

- `AppSettings` no longer carries `theme` / `language`; the encrypted payload keeps only auto-lock
  and clipboard settings, and legacy fields are dropped on the next write.
- Dependencies are no longer shipped inside `app.asar`: front-end libraries are already bundled by
  Vite, which shrinks the archive from 75 MB to about 1.2 MB.
- Windows executables now carry the application icon, product name and version (previously they kept
  Electron's defaults); the workaround config `electron-builder.portable.yml` was removed.
- Releases are published to GitHub Releases with `SHA256SUMS.txt` instead of loose artifacts.
- Unused exports (`satisfiesConfig`, `MAX_SEARCH_RESULTS`) were removed.
- The roadmap is now organized around three milestones (M1/M2/M3); the gap table in the
  requirements baseline refers to them instead of bare version numbers.
- `react-router-dom` upgraded to 7.18.5, which clears two moderate audit advisories in the 6.x line.
- Deprecated antd `destroyOnClose` replaced with `destroyOnHidden`.
- New application icon: dark rounded tile with a blue keyhole frame, generated from
  `build/icon-source.png` by `tools/generate-icon.py`; every `.ico` size is drawn separately so small
  icons stay crisp.

## [0.1.0] - 2026-10-05

### Added

- Project foundation for Electron + React + TypeScript + Vite.
- Argon2id key derivation and AES-256-GCM authenticated encryption.
- Versioned encrypted vault file format with atomic writes and single-writer lock.
- Unlock session, automatic locking and system lock/suspend handling.
- Vault record CRUD with exact password preservation and local search.
- Secure password generator for 8-20 characters with ambiguous-character exclusion.
- Encrypted backup export and replace-with-rollback restore.
- Clipboard auto-clear and settings management.
- Unit tests for crypto, storage, password generation and vault workflows.
