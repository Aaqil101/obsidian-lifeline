<div align="center">

<img src="assets/lifeline.png" alt="Lifeline icon" width="160">

<h1>Lifeline</h1>

<p><strong>Your YouTube library, backed up as plain Markdown.</strong></p>

<p>Because accounts get banned, but vaults don't.</p>

<p>
  <a href="https://github.com/Aaqil101/obsidian-lifeline/releases/latest"><img src="https://img.shields.io/github/v/release/Aaqil101/obsidian-lifeline?style=for-the-badge&label=release" alt="Latest release"></a>
  <a href="https://obsidian.md"><img src="https://img.shields.io/badge/Obsidian-1.14%2B-7C3AED?style=for-the-badge&logo=obsidian&logoColor=white" alt="Obsidian 1.14 or newer"></a>
  <a href="https://github.com/Aaqil101/obsidian-lifeline/blob/master/LICENSE"><img src="https://img.shields.io/github/license/Aaqil101/obsidian-lifeline?style=for-the-badge&label=license" alt="License"></a>
  <a href="https://github.com/Aaqil101/obsidian-lifeline/stargazers"><img src="https://img.shields.io/github/stars/Aaqil101/obsidian-lifeline?style=for-the-badge&label=stars" alt="GitHub stars"></a>
  <a href="#security--privacy"><img src="https://img.shields.io/badge/telemetry-none-success?style=for-the-badge" alt="No telemetry"></a>
</p>

<p>
  <a href="#install">Install</a> |
  <a href="#quick-start">Quick start</a> |
  <a href="#documentation">Documentation</a> |
  <a href="#security--privacy">Security</a> |
  <a href="#development">Development</a> |
  <a href="#support">Support</a>
</p>

</div>

---

Lifeline is a **desktop-only** Obsidian plugin that turns your YouTube subscriptions, playlists, and watch-later list into a local Markdown archive. Every entry is a Dataview inline field, so you can query it, sort it, or read it as plain text.

## Why Lifeline?

YouTube accounts get terminated, playlists get emptied, and videos disappear without notice. Your vault is local and under your control.

- **Yours to keep.** Plain Markdown, no database, no lock-in.
- **Yours to query.** Every channel and video is a Dataview record.
- **Yours to trust.** No telemetry, no third-party services, no video downloads.

## What you get

| Output | What it gives you |
| --- | --- |
| **Channels.md** | Every subscription, with optional handle, subscriber count, country, avatar, and banner fields. |
| **Playlists/** | One note per backed-up playlist, plus Watch Later and the two opt-in liked lists. |
| **Watch Later.md** | A dedicated note for the playlist you use as your watch-later substitute. |
| **Liked Videos.md** and **Liked Music.md** | Opt-in backups of your thumbs-up list and YouTube Music's liked songs. |
| **Dashboard.md** | An opt-in native dashboard with channels, playlists, new videos, and attention panels. |
| **sync-log.json** | The most recent 200 sync runs, kept in the plugin folder. |

Everything lands inside your vault. There are no proprietary formats and no databases.

## A peek at the output

Each line is one record:

```markdown
- [channel:: [Blender Guru](https://www.youtube.com/channel/UCxyz)] [subscribed_on:: 2024-05-06] [subscribers:: 4670000] [videos:: 1200] [country:: NL]
- [title:: [Video Title](https://www.youtube.com/watch?v=abc123)] [channel:: [Blender Guru](https://www.youtube.com/channel/UCxyz)] [date:: 2026-01-05] [published:: 2024-05-03]
```

Query it with Dataview, or read it as text.

## Built for Obsidian

- **Native dashboard.** A live overview of channels, playlists, and new videos, with no Dataview dependency.
- **Views in notes.** Poster, Chips, and Table layouts for every note, with search, filters, and paging built in.
- **Images your way.** Keep remote URLs, or download avatars, banners, and thumbnails once for fully offline notes.
- **Quota aware.** Every request is counted, every failure is isolated, and a soft limit warns you before the daily quota runs out.

## Install

Lifeline is listed in the Obsidian community catalog: [community.obsidian.md/plugins/lifeline](https://community.obsidian.md/plugins/lifeline).

### Community plugins browser (recommended)

1. Open **Settings → Community plugins** and make sure restricted mode is off.
2. Select **Browse**, search for **Lifeline**, and install it.
3. Enable **Lifeline**.

### BRAT

1. Install [BRAT](https://github.com/TfTHacker/obsidian-brat) from the community plugins browser.
2. Open **Settings → BRAT → Add beta plugin** and enter `Aaqil101/obsidian-lifeline`.
3. Enable **Lifeline** under **Settings → Community plugins**.

### Manual

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/Aaqil101/obsidian-lifeline/releases/latest).
2. Copy them into `<YourVault>/.obsidian/plugins/lifeline/`.
3. Reload Obsidian and enable **Lifeline** under **Settings → Community plugins**.

Lifeline requires Obsidian **1.14.0 or newer** and a desktop operating system. Full steps are on [Installation](https://github.com/Aaqil101/obsidian-lifeline/wiki/Installation).

## Quick start

1. Install Lifeline and enable it.
2. Create a Google Cloud project and an OAuth **Desktop app** client. Follow [Google Cloud setup](https://github.com/Aaqil101/obsidian-lifeline/wiki/Google-Cloud-setup).
3. Store the client ID and client secret under **Settings → Lifeline → Google credentials**, then select **Authenticate with Google**. Follow [Connect Obsidian](https://github.com/Aaqil101/obsidian-lifeline/wiki/Connect-Obsidian).
4. Set **Output folder** and **Journal folder** under **Notes**. Both are required.
5. Select **Sync now**, use the ribbon icon, or run **Lifeline: Sync now**.

> [!TIP]
> The first sync backs up every playlist. Use **Playlists → Backed-up playlists** to turn off the ones you do not want.

## Documentation

Full documentation lives on the [wiki](https://github.com/Aaqil101/obsidian-lifeline/wiki).

| Get started | Make it yours | Go deeper |
| --- | --- | --- |
| [Installation](https://github.com/Aaqil101/obsidian-lifeline/wiki/Installation) | [Settings](https://github.com/Aaqil101/obsidian-lifeline/wiki/Settings) | [Syncing and quota](https://github.com/Aaqil101/obsidian-lifeline/wiki/Syncing-and-quota) |
| [Google Cloud setup](https://github.com/Aaqil101/obsidian-lifeline/wiki/Google-Cloud-setup) | [What gets written](https://github.com/Aaqil101/obsidian-lifeline/wiki/What-gets-written) | [Security and privacy](https://github.com/Aaqil101/obsidian-lifeline/wiki/Security-and-privacy) |
| [Connect Obsidian](https://github.com/Aaqil101/obsidian-lifeline/wiki/Connect-Obsidian) | [Playlists](https://github.com/Aaqil101/obsidian-lifeline/wiki/Playlists) | [Troubleshooting](https://github.com/Aaqil101/obsidian-lifeline/wiki/Troubleshooting) |
| [Quick start](#quick-start) | [Dashboard](https://github.com/Aaqil101/obsidian-lifeline/wiki/Dashboard) | [Upgrading](https://github.com/Aaqil101/obsidian-lifeline/wiki/Upgrading) |
| | [Views in notes](https://github.com/Aaqil101/obsidian-lifeline/wiki/Views-in-notes) | [Development](https://github.com/Aaqil101/obsidian-lifeline/wiki/Development) |
| | [Images in notes](https://github.com/Aaqil101/obsidian-lifeline/wiki/Images-in-notes) | |
| | [Dataview recipes](https://github.com/Aaqil101/obsidian-lifeline/wiki/Dataview-recipes) | |

## Security & privacy

- **Secrets stay in your system keychain.** The OAuth client ID, client secret, and refresh token are stored through Obsidian's `SecretStorage` (Obsidian 1.11.4 or newer). That uses the OS credential store, such as Windows Credential Manager or macOS Keychain. They are **never** written to `data.json`, the `state/` folder, or any file in your vault. Those files hold only secret names, preferences, and sync state.
- **What leaves your machine:**
  - OAuth calls to `accounts.google.com` and `oauth2.googleapis.com`.
  - YouTube Data API calls to `www.googleapis.com/youtube/v3`, with the `youtube.readonly` scope.
  - Image requests to `yt3.ggpht.com` and `i.ytimg.com`, but only when an image setting is on Link or Download.
- **Images are opt-in and off by default.** With Link, a note view loads each image from Google's image hosts, which reveals the note you opened and your IP address. With Download, the same images are fetched once, during sync. After that, opening a note requests nothing, and the views never fetch anything themselves.
- **Vault contents stay local.** Lifeline never sends your vault contents, note titles, or file names to Google. It only requests the data and images named above.
- **No telemetry, no third-party services, no remote code.** Every view is rendered locally by the plugin.
- **Revoking access:** remove Lifeline at [myaccount.google.com/permissions](https://myaccount.google.com/permissions), and delete the stored secrets from Obsidian's secret storage if you want. The keychain is per machine, so on a new machine you authenticate again.

## Limitations

- **Desktop only.** The OAuth flow uses a loopback redirect on `127.0.0.1`, which mobile Obsidian doesn't support.
- **YouTube's system Watch Later list is not available through the API.** Pick a playlist as your substitute under **Playlists → Watch later playlist**. Lifeline writes it to `Watch Later.md`.
- **Liked videos and Liked music use undocumented system playlist ids.** Google could refuse them without notice. Both are off by default, and a refusal costs only that list for that run.
- **One Google account per vault.**
- **Syncs only while Obsidian is open.** Lifeline checks every minute while the app is open and syncs when the last successful one is older than **Sync interval**, or when you start a sync. An optional Windows runner can sync a closed vault; see [Background sync on Windows](https://github.com/Aaqil101/obsidian-lifeline/wiki/Background-sync).

## Background sync on Windows (optional)

The runner is a personal tool built from this repository. It is not part of the community plugin release, and the plugin never installs, launches, or updates it.

It runs the same sync engine while Obsidian is closed:

- `lifeline-sync.exe`, a single executable built with Node 26.
- `lifeline-sync-host.exe`, an AutoHotkey v2 tray host that ticks every minute.
- One Task Scheduler task at logon that starts the host and restarts it if it crashes.

It reads the plugin's `data.json` and `state/` folder, skips whenever Obsidian is running, and skips while another sync holds `state/sync.lock`. Credentials are separate from the plugin: DPAPI-encrypted for your Windows user. The plugin can export only its OAuth client ID and secret to the runner on an explicit command; the refresh token stays separate.

```powershell
npm run build:cli
.\dist\lifeline-sync.exe login --vault "C:\path\to\your\vault"
.\dist\lifeline-sync.exe check
powershell -ExecutionPolicy Bypass -File .\scripts\install-task.ps1
```

If Lifeline is already configured in Obsidian, run **Export Google client for background sync** from the command palette before `login`. The export holds only the client ID and secret, encrypted with Windows DPAPI, and `login` deletes it after a successful connection.

For other Windows users, download `Lifeline-Sync-Setup-<version>.exe` from the [release](https://github.com/Aaqil101/obsidian-lifeline/releases) that matches the plugin version. The setup places the executables in `C:\Program Files\Lifeline Sync` and keeps settings, logs, and encrypted credentials in `%APPDATA%\lifeline-sync`. `npm run build:installer` builds the same setup locally, and the `install-task.ps1` path above remains the development route.

Setup, the tray menu, commands, and removal are on [Background sync on Windows](https://github.com/Aaqil101/obsidian-lifeline/wiki/Background-sync).

The Lifeline icon combines the red YouTube shape with "Life line reading" by Arijit Adak, from [Noun Project](https://thenounproject.com/browse/icons/term/life-line-reading/) (CC BY 3.0); see [CREDITS.md](CREDITS.md). Lifeline is not affiliated with YouTube or Google.

## Development

```bash
npm install
npm run dev      # esbuild watch mode
npm run build    # type-check and production bundle
npm run lint     # eslint with the obsidianmd plugin rules
npm run check    # verify manifest fundingUrl matches src/constants.ts
npm run build:cli  # build the optional Windows background runner
npm run deploy   # build, then copy artifacts into your vault's plugin folder
```

`npm run deploy` writes into a vault, so run it yourself when you want to test in Obsidian. The `wiki/` folder publishes to the GitHub wiki automatically when a push to `master` changes it. Source layout, release steps, and the wiki source are on [Development](https://github.com/Aaqil101/obsidian-lifeline/wiki/Development).

Issues and pull requests are welcome at [github.com/Aaqil101/obsidian-lifeline/issues](https://github.com/Aaqil101/obsidian-lifeline/issues).

## Support

Lifeline is free and open source. If it saves you time, you can [sponsor its development on GitHub Sponsors](https://github.com/sponsors/Aaqil101). Sponsorship is optional and never unlocks anything.

- [GitHub Sponsors](https://github.com/sponsors/Aaqil101)
- [Report a problem](https://github.com/Aaqil101/obsidian-lifeline/issues)
- [Release notes](https://github.com/Aaqil101/obsidian-lifeline/releases)

Lifeline shows a one-time support prompt after an update, and a **Support** section in settings. Both are static links inside the plugin's own interface: nothing is fetched or sent, and no link opens until you select a button.

## License

Copyright (C) 2026 Aaqil101.

Lifeline is free software licensed under the [GNU General Public License v3.0 or later](LICENSE).
