# Lifeline Sync runner 0.7.0

The 0.7.0 runner replaces the [AutoHotkey](https://www.autohotkey.com/) tray
host with a small [.NET 10](https://dotnet.microsoft.com/)
[WPF](https://learn.microsoft.com/dotnet/desktop/wpf/overview/) app and adds a
status card. It runs the same sync engine as Lifeline 0.7.0 while
[Obsidian](https://obsidian.md/) is closed.

## Changes

### New Tray Host

- A single left-click opens a status card with the current state, the next due
  time and a live countdown, the interval progress, and the last run's video,
  playlist, and channel counts.
- The card shows the one thing that matters: paused, backing off, a version
  mismatch, a state error, or who owns syncing this vault.
- Quick actions: **Sync now**, **Pause 1h** or **Resume**, **Open log**, and
  **Config**.
- Right-click opens a minimal text-only dark menu with the same actions.
- The host is self-contained: no AutoHotkey install, and no .NET runtime
  requirement on the target machine.
- The card opens from cached status and refreshes in the background, so it
  appears without starting a process first.

### Runner Gate

- `lifeline-sync.exe gate` reports whether a sync would start, and why.
- The runner now skips only while Obsidian has this vault open with Lifeline
  loaded. Obsidian open on another vault, or with Lifeline disabled, no longer
  blocks it.
- A manual **Sync now** keeps the **Switch to Obsidian** dialog for the case
  where the plugin owns the vault.

### Status Feed

- `lifeline-sync.exe status --card` prints flat `key=value` fields for the tray
  host. `--json` and `--tray` are unchanged.

## Install

- Install the Lifeline 0.7.0 plugin first. The runner refuses to run when its
  version and the vault's `manifest.json` disagree.
- Download `Lifeline-Sync-Setup-0.7.0.exe` and its `.sha256` from this release.
- Run the setup. It installs to `C:\Program Files\Lifeline Sync` and registers
  the logon task.
- If login did not finish, run `lifeline-sync.exe login` and enter the OAuth
  client ID and secret.
- Existing `%APPDATA%\lifeline-sync\credentials.dat` keeps working; no re-login
  is needed.
- The setup replaces the old tray host. Settings, logs, and sync state stay in
  place.
- The setup is larger because it bundles the .NET runtime; no separate runtime
  install is needed.
- Setup and removal: [Background sync on Windows](https://github.com/Aaqil101/obsidian-lifeline/wiki/Background-sync).
- The setup is unsigned, so SmartScreen may warn on first run.
