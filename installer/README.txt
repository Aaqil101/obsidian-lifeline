Lifeline Sync background runner

This optional Windows runner keeps your Lifeline notes up to date while
Obsidian is closed. The Obsidian plugin is installed separately from the
community plugin catalog.

Before installing
-----------------
1. Install the Lifeline plugin in Obsidian.
2. Connect Google in the plugin and run one sync.
3. Have the OAuth client ID and secret from Google Cloud ready. The
   runner's login asks for them in the terminal that opens, with input
   hidden, and stores them encrypted for your Windows user.

After installing
----------------
- Leave "Connect Google now" checked to finish the runner login in the
  terminal that opens. The browser consent completes there.
- The tray host starts at logon and ticks every minute. It syncs while the
  plugin is not running this vault: Obsidian closed, or open on another vault.
  Clicking Sync now while the plugin is on duty shows a message instead.
- Hover the tray icon for the last run and next due time, or click it once for
  the status card with the countdown, counts, and quick actions.
- Settings, logs, and encrypted credentials stay in
  %APPDATA%\lifeline-sync, never in Program Files.

Executables are installed in:
  C:\Program Files\Lifeline Sync
