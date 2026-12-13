Optional Windows background runner for Lifeline 0.5.0.

The plugin syncs while Obsidian is open. This runner runs the same sync engine while Obsidian is closed.

- `Lifeline-Sync-Setup-0.5.0.exe`: per-machine installer. Executables go to `C:\Program Files\Lifeline Sync`; settings, logs, and DPAPI credentials stay in `%APPDATA%\lifeline-sync`.
- `Lifeline-Sync-Setup-0.5.0.exe.sha256`: checksum.
- Install the Lifeline 0.5.0 plugin first, then run `lifeline-sync.exe login` and enter the OAuth client ID and secret when prompted. The 0.5.0 plugin's **Export Google client for background sync** command is optional.
- The setup is unsigned, so SmartScreen may warn on first run.

Setup, tray menu, and removal: https://github.com/Aaqil101/obsidian-lifeline/wiki/Background-sync
