## What This Is

Lifeline's plugin syncs only while Obsidian is open. The background runner is an optional companion tool built from the same repository that runs the same sync engine on Windows while Obsidian is closed. It is **not** in the community plugin catalog, and the plugin never installs, launches, or updates it.

Two files make it up:

- `lifeline-sync.exe`, a single executable that contains Node and the shared sync engine.
- `lifeline-sync-host.exe`, a compiled AutoHotkey v2 tray host that ticks every minute and starts the runner.

The ready-made setup is published on the [Releases](https://github.com/Aaqil101/obsidian-lifeline/releases) page as `Lifeline-Sync-Setup-<version>.exe`, attached to the same release as the plugin. Download it there, or build it from source.

The runner reads the plugin's own `data.json`, `state/` folder, `manifest.json`, and `sync-log.json`, so both hosts write the same notes and state. It skips whenever Obsidian is running, because the plugin's own poll owns the vault then.

## Requirements

- Windows 10 or newer.
- The Lifeline plugin installed and configured once in Obsidian: output folder, journal folder, playlists, and **Sync interval**.
- The OAuth client ID and secret from [Google Cloud setup](Google-Cloud-setup).
- To install the downloaded setup: nothing else.
- To build it: Node 26 or newer, and AutoHotkey v2 with **Ahk2Exe** (the "Compile" component, a separate download from the AutoHotkey installer).

## Install the Runner

1. Configure Lifeline in Obsidian and run one sync, so `data.json` and `state/` exist.
2. Run **Export Google client for background sync** from the Obsidian command palette. It writes a DPAPI-encrypted `client-import.dat` with only the client ID and secret. `login` uses it once, then deletes it after a successful connection; the refresh token is never exported.
3. Download `Lifeline-Sync-Setup-<version>.exe` from [Releases](https://github.com/Aaqil101/obsidian-lifeline/releases). Use the release whose version matches the installed plugin.
4. Run the setup. It installs to `C:\Program Files\Lifeline Sync`, registers the logon task, and offers **Connect Google now**; leave it checked to finish `login` in the terminal that opens. If no export exists, `login` asks for the client ID and secret with echo off.
5. Check the tray icon. Its tooltip shows the last run and the next due time.

The setup is unsigned, so Windows shows **Unknown publisher** and SmartScreen may block it with **Windows protected your PC**. Choose **More info**, then **Run anyway**. Each release includes a `.sha256` file next to the setup if you want to verify the download.

The task runs at logon with a two minute delay, restarts the host if it crashes, and has no execution time limit. It never runs a sync itself.

## Build from Source

Use this for development, or when no setup is published for your plugin version.

1. Build the runner from the repository root:

   ```bash
   npm install
   npm run build:cli
   ```

   This writes `dist/lifeline-sync.exe`, `dist/lifeline-sync.cjs`, `dist/sea-config.json`, and, when Ahk2Exe is found, `dist/lifeline-sync-host.exe`. If it says Ahk2Exe was not found, install the compiler or set `AHK2EXE` to its path and run it again.

2. Log in once from a terminal. A console is required for the consent and, when no export exists, for the secret prompt with echo off:

   ```powershell
   .\dist\lifeline-sync.exe login --vault "C:\path\to\your\vault"
   ```

   Login scans every top-level folder for the plugin's config folder, so a renamed one needs no extra flag. If it cannot find the plugin, add `--plugin-dir "C:\path\to\config\plugins\lifeline"`.

   If Lifeline is already configured, run **Export Google client for background sync** first, and `login` uses that export instead of asking. The refresh token is never exported.

3. Validate the setup without touching the network:

   ```powershell
   .\dist\lifeline-sync.exe check
   ```

4. Install the logon task:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\install-task.ps1
   ```

   It copies the two executables to `%APPDATA%\lifeline-sync`, registers one task named **Lifeline Background Sync**, and starts the tray host.

### Build the Setup

`npm run build:installer` builds `dist/Lifeline-Sync-Setup-<version>.exe` from the `dist` exes, with Inno Setup 6.7 or newer installed. It is the same setup published on Releases.

## The Tray Host

The tray icon tooltip shows the last run, the next due time, and whether Obsidian is running. The menu has:

- **Sync now** (double-click also works), which bypasses the interval and any failure backoff.
- **Pause for 1 hour** and **Resume automatic sync**.
- **Open log** and **Open config folder**.
- **Exit**.

The host only ticks. The runner decides whether the interval has elapsed, so the plugin and the host can never disagree about when a sync is due.

## Commands

| Command | What it does |
| --- | --- |
| `login [--vault <path>] [--plugin-dir <path>]` | One-time OAuth; uses an exported client file when present, and stores the client secret and refresh token with DPAPI |
| `sync [--force]` | Runs the shared engine when due, or immediately with `--force` |
| `status [--json\|--tray]` | Last run, due time, lock, Obsidian, credentials |
| `check` | Vault, plugin folder, version, settings, state, credentials, lock |

Exit codes: `0` means ok, a warning, not due, or skipped. `1` means the sync failed. `2` means configuration, version, or the check failed.

## Files

| Path | Contents |
| --- | --- |
| `C:\Program Files\Lifeline Sync` | Installed executables and `install-task.ps1` when you use the setup |
| `%APPDATA%\lifeline-sync\config.json` | Vault path, OAuth client ID, detected plugin folder, optional log path |
| `%APPDATA%\lifeline-sync\credentials.dat` | Client secret and refresh token, encrypted with DPAPI for the current Windows user |
| `%APPDATA%\lifeline-sync\lifeline.log` | Text log for runs while Obsidian is closed, rotated at 1 MB |
| `%APPDATA%\lifeline-sync\runner-state.json` | Present only after a failed run: retry count and next attempt time |
| `%APPDATA%\lifeline-sync\client-import.dat` | Temporary: client ID and secret exported from Obsidian, DPAPI-encrypted, deleted after a successful login |

`config.json` holds no secrets. If you want the runner files somewhere else (a portable drive, a test folder), set `LIFELINE_SYNC_HOME` before running it.

## How a Run Decides

1. If `Obsidian.exe` is running, stop. The plugin's poll handles it.
2. If the last run failed, wait out the backoff: 15 minutes, then 30, 60, and 120 at most. A success clears it, and `--force` bypasses it.
3. If `state/sync.lock` is held by a live run, wait briefly, then give up.
4. If `state.lastSuccessAt` is newer than **Sync interval** minutes, stop.
5. Otherwise run the same `src/sync.ts` the plugin uses, under the same lock.

The backoff lives in `%APPDATA%\lifeline-sync\runner-state.json`, because each runner invocation is a new process. A successful run deletes it. A run that happens while Obsidian is closed still appends to `sync-log.json`, so the plugin's **Open sync log** shows it later.

## Security

- Credentials are the runner's own and are encrypted with Windows DPAPI in the **CurrentUser** scope. The plugin's Obsidian keychain is never read by the runner.
- The plugin can export the OAuth client ID and secret to the runner with the explicit **Export Google client for background sync** command. The export is DPAPI-encrypted and contains no refresh token; `login` deletes it after success.
- DPAPI CurrentUser needs you to be logged on, which is why the task runs at logon and not at boot.
- The refresh token has the read-only `youtube.readonly` scope.
- If your Google OAuth app is still in **Testing** mode, Google expires refresh tokens after 7 days. Publish the app, or run `login` again each week.

## Troubleshooting

- **The tray says "not configured".** Run `lifeline-sync.exe login` once, then restart the host or choose **Sync now**.
- **Nothing syncs.** Run `lifeline-sync.exe status`. It reports the due time, the lock holder, and whether Obsidian is running. Run `check` for the full list.
- **"Runner version does not match plugin".** The plugin updated; install the runner setup whose version matches, or run `npm run build:cli` and reinstall.
- **"Token refresh failed".** The Google app is in Testing mode and the token expired, or access was revoked. Run `login` again.
- **The task does not start.** Open Task Scheduler and check **Lifeline Background Sync**. The host is a GUI program, so a missing icon in the tray usually means the task is disabled or the copied executable is missing.

## Removing It

If you installed with the setup, uninstall **Lifeline Sync** from **Settings → Apps → Installed apps**. It stops the host, removes the task and Program Files files, and asks before deleting `%APPDATA%\lifeline-sync`.

If you installed from source, unregister the task and stop the host:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install-task.ps1 -Remove
```

Delete `%APPDATA%\lifeline-sync` to remove the runner's files, credentials, and log. The plugin and your notes are untouched.

## Credits

The Lifeline icon, here and in the tray, combines the red YouTube shape with "Life line reading" by Arijit Adak, from [Noun Project](https://thenounproject.com/browse/icons/term/life-line-reading/) (CC BY 3.0). YouTube and the YouTube logo are trademarks of Google LLC; Lifeline is not affiliated with, endorsed by, or sponsored by YouTube or Google. Full credit is in `CREDITS.md`.

## Related Pages

- [Syncing and quota](Syncing-and-quota)
- [Security and privacy](Security-and-privacy)
- [Troubleshooting](Troubleshooting)
