# Privacy Policy

> Applies to SecurePass 0.1.0 and later.
> In one sentence: **your passwords never leave your computer. No account, no cloud, no telemetry,
> no analytics.**
>
> 中文版：[docs/PRIVACY.zh-CN.md](docs/PRIVACY.zh-CN.md)

## 1. Data the app handles

Everything below stays on the device; nothing is transmitted.

| Data                                             | Location                                     | Encrypted                                            | Purpose                        |
| ------------------------------------------------ | -------------------------------------------- | ---------------------------------------------------- | ------------------------------ |
| Vault (items, notes, tags)                       | `vault.securepass` in the app data directory | ✅ AES-256-GCM, key derived from the master password | Store your entries             |
| Previous vault copy                              | `vault.securepass.bak`, same directory       | ✅ same as above                                     | Roll back an interrupted write |
| UI preferences (theme, language, accent, layout) | `ui-preferences.json`, same directory        | ❌ plain text, contains no entry data                | Keep the look between runs     |
| Window position and size                         | `window-state.json`, same directory          | ❌ plain text, coordinates only                      | Restore the window             |
| Runtime log                                      | `logs/main.log` (rotates at 512 KB)          | ❌ plain text, **redacted**                          | Troubleshooting                |

Default data directories:

- Windows: `%APPDATA%\SecurePass`
- macOS: `~/Library/Application Support/SecurePass`
- Linux: `~/.config/SecurePass`

The About panel in Settings opens this directory for you.

## 2. What never reaches the log

- No master password, entry password, note body or decrypted vault content is logged;
- Values whose field name contains `password`, `passphrase`, `secret`, `token`, `apiKey`, `dataKey`,
  `kek` or `dek` are replaced with `[redacted]`;
- Base64 fragments of 40+ characters (possible keys or ciphertext) are replaced with `[redacted]`;
- Exception messages and stack traces go through the same redaction, and stacks are truncated to the
  first 2000 characters;
- What remains looks like `[ipc] vault:unlock failed: INVALID_MASTER_PASSWORD` — error codes only.

Logs are never uploaded automatically; you decide whether to attach one to a bug report.

## 2.1 Crash dumps and the diagnostics bundle

- If a process crashes, Electron's crash reporter writes a dump to the app's own data folder
  (`app.getPath('crashDumps')`, under `%APPDATA%\SecurePass` on Windows). `uploadToServer` is `false`
  and the app has no reporting endpoint, so dumps stay on your disk;
- “Settings → About → Export diagnostics” is a **manual** action: it opens a save dialog and writes one
  JSON file wherever you choose. It contains the app/runtime versions, the data-folder path, the
  non-secret settings, the UI preferences, the last 200 log lines (already redacted) and the **names and
  sizes** of crash dumps — never the dump contents, never entry data, never the master password;
- Nothing is sent anywhere by that export: the file is yours to review before attaching it to an issue.

## 3. The only network request: manual update check

- Triggered **only** when you click “Check for updates” in Settings → About;
- Request: one `GET https://api.github.com/repos/<owner>/<repo>/releases/latest` carrying only
  `Accept`, `X-GitHub-Api-Version` and `User-Agent: SecurePass/<version>`;
- **Nothing is uploaded**: no account identifier, no entry data, no device fingerprint, no install ID,
  empty request body;
- No cookies or local storage are used for tracking; the response is used in memory to compare version
  numbers and is not written to disk;
- Failures (offline, 8-second timeout, GitHub unreachable) surface once in the UI — no retry, no queue,
  no reporting;
- To stay fully offline, simply never click that button; every other feature works without a network.

As a third party, GitHub records request logs (IP address, user agent) according to its own privacy
policy — normal behaviour for any HTTP request, outside this app's control.

## 4. Local system interactions (no network involved)

- **Clipboard**: copying a password or username writes to the system clipboard and clears it after the
  configured delay (30 seconds by default); locking the vault clears it immediately, but only if the
  clipboard still holds what this app put there — anything you copied later is left alone. Automatic
  clearing cannot remove copies already recorded by third-party clipboard history tools.
- **Title bar colour**: synchronised through Electron's `titleBarOverlay` API.
- **System idle time**: `powerMonitor.getSystemIdleTime()` plus window focus state drive auto-lock; the
  values are never persisted or transmitted.
- **Lock screen / suspend events**: the vault is locked immediately when the OS reports them.

## 5. What this app never does

- ❌ No registration, no email collection;
- ❌ No crash reporting, no usage statistics, no analytics SDK;
- ❌ No reading or writing of user files outside the vault (backup and restore only touch the path you
  pick);
- ❌ No cloud sync and no master-password recovery — the master password exists only in your head.

## 6. How to verify all of this yourself

1. Disconnect the network and use every feature except “Check for updates”;
2. Watch the traffic: a single TLS connection to `api.github.com` appears only after you click that
   button;
3. Search every file in the data directory for entry titles, usernames and passwords in plain text and
   in base64 form — `docs/TEST-REPORT.zh-CN.md` §5 documents the method and the results;
4. Read `src/main/services/log.service.ts`, `src/main/services/update.service.ts` and
   `src/main/services/clipboard.service.ts` — those three files contain all the relevant logic.
