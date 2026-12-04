# Lifeline

Back up your YouTube subscriptions, playlists, and Watch Later list into Markdown notes in your Obsidian vault. Because accounts get banned, but vaults don't.

Lifeline is a **desktop-only** Obsidian plugin that exports:

- **Channels.md**: every channel you're subscribed to, as Dataview-queryable fields
- **Playlists/\*.md**: one note per playlist you choose to back up
- **Watch Later.md**: a dedicated note for the playlist you use as your watch-later substitute
- **Liked Videos.md** and **Liked Music.md**: opt-in backups of the thumbs-up list and YouTube Music's liked songs
- **Dashboard.md**: an opt-in native dashboard over your backup
- **sync-log.json** in the plugin folder: the most recent 200 sync runs

All output is plain Markdown inside your vault. There are no proprietary formats and no databases. Every entry is a record you can query with Dataview. Lifeline never downloads videos and has no telemetry.

**Documentation:** [Wiki home](https://github.com/Aaqil101/obsidian-lifeline/wiki) | [Installation](https://github.com/Aaqil101/obsidian-lifeline/wiki/Installation) | [Settings](https://github.com/Aaqil101/obsidian-lifeline/wiki/Settings) | [Troubleshooting](https://github.com/Aaqil101/obsidian-lifeline/wiki/Troubleshooting)

## Why

YouTube accounts get terminated, playlists get emptied, and videos disappear without notice. Your Obsidian vault is local and under your control. Lifeline keeps a durable record of what you watched and organized, as plain text, in your vault.

## Install

Lifeline is listed in the Obsidian community catalog: [community.obsidian.md/plugins/lifeline](https://community.obsidian.md/plugins/lifeline).

- **Community plugins browser (recommended):** open **Settings → Community plugins**, turn off restricted mode, select **Browse**, search for **Lifeline**, install it, and enable it.
- **BRAT:** install [BRAT](https://github.com/TfTHacker/obsidian-brat), open **Settings → BRAT → Add beta plugin**, enter `Aaqil101/obsidian-lifeline`, then enable **Lifeline**.
- **Manual:** download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/Aaqil101/obsidian-lifeline/releases/latest), copy them into `<YourVault>/.obsidian/plugins/lifeline/`, reload Obsidian, and enable the plugin.

Lifeline requires Obsidian **1.14.0 or newer** and a desktop operating system. Full steps are on [Installation](https://github.com/Aaqil101/obsidian-lifeline/wiki/Installation).

## Quick start

1. Install Lifeline and enable it.
2. Create a Google Cloud project and an OAuth **Desktop app** client. Follow [Google Cloud setup](https://github.com/Aaqil101/obsidian-lifeline/wiki/Google-Cloud-setup).
3. Store the client ID and client secret under **Settings → Lifeline → Google credentials**, then select **Authenticate with Google**. Follow [Connect Obsidian](https://github.com/Aaqil101/obsidian-lifeline/wiki/Connect-Obsidian).
4. Set **Output folder** and **Journal folder** under **Notes**. Both are required.
5. Select **Sync now**, use the ribbon icon, or run **Lifeline: Sync now**.

The first sync backs up every playlist. Use **Playlists → Backed-up playlists** to turn off the ones you do not want.

## What you get

- **Channels.md** with one bullet per subscription and optional fields such as handle, subscriber count, country, avatar, and banner.
- **Playlists/** with one note per backed-up playlist, plus Watch Later and the two opt-in liked lists.
- **State in the plugin folder**: `data.json`, `sync-log.json`, and the `state/` folder. None of them holds secrets.
- **Views and images** are opt-in. Notes stay plain Markdown, and every entry remains queryable with Dataview.

The full output tree, frontmatter, bullet schemas, companion data notes, and journal rules are on [What gets written](https://github.com/Aaqil101/obsidian-lifeline/wiki/What-gets-written).

## Documentation

| Page | What it covers |
| --- | --- |
| [Installation](https://github.com/Aaqil101/obsidian-lifeline/wiki/Installation) | Requirements and all three install paths |
| [Google Cloud setup](https://github.com/Aaqil101/obsidian-lifeline/wiki/Google-Cloud-setup) | Project, API, branding, audience, and OAuth client |
| [Connect Obsidian](https://github.com/Aaqil101/obsidian-lifeline/wiki/Connect-Obsidian) | Keychain secrets, authentication, and required folders |
| [Settings](https://github.com/Aaqil101/obsidian-lifeline/wiki/Settings) | Every group, row, and default |
| [What gets written](https://github.com/Aaqil101/obsidian-lifeline/wiki/What-gets-written) | Output layout, fields, companion notes, Shorts, and journal links |
| [Playlists](https://github.com/Aaqil101/obsidian-lifeline/wiki/Playlists) | Backed-up lists, saved IDs, Watch Later, liked lists, and removed videos |
| [Dashboard](https://github.com/Aaqil101/obsidian-lifeline/wiki/Dashboard) | Note or tab, panels, hero banner, and limits |
| [Views in notes](https://github.com/Aaqil101/obsidian-lifeline/wiki/Views-in-notes) | Poster, Chips, Table, toolbar, and paging |
| [Images in notes](https://github.com/Aaqil101/obsidian-lifeline/wiki/Images-in-notes) | Link and Download modes, paths, and blurring |
| [Dataview recipes](https://github.com/Aaqil101/obsidian-lifeline/wiki/Dataview-recipes) | Ready-to-paste queries |
| [Syncing and quota](https://github.com/Aaqil101/obsidian-lifeline/wiki/Syncing-and-quota) | Manual and startup sync, logs, and quota costs |
| [Security and privacy](https://github.com/Aaqil101/obsidian-lifeline/wiki/Security-and-privacy) | Keychain storage, network calls, and revoking access |
| [Troubleshooting](https://github.com/Aaqil101/obsidian-lifeline/wiki/Troubleshooting) | Auth, state, image, and dashboard fixes |
| [Upgrading](https://github.com/Aaqil101/obsidian-lifeline/wiki/Upgrading) | Old note and state migrations |
| [Development](https://github.com/Aaqil101/obsidian-lifeline/wiki/Development) | Scripts, source layout, and releases |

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
- **No background scheduler.** A sync runs at startup if one is due, or when you start it.

## Development

```bash
npm install
npm run dev      # esbuild watch mode
npm run build    # type-check and production bundle
npm run lint     # eslint with the obsidianmd plugin rules
npm run deploy   # build, then copy artifacts into your vault's plugin folder
```

`npm run deploy` writes into a vault, so run it yourself when you want to test in Obsidian. The `wiki/` folder publishes to the GitHub wiki automatically when a push to `master` changes it. Source layout, release steps, and the wiki source are on [Development](https://github.com/Aaqil101/obsidian-lifeline/wiki/Development).

## License

Copyright (C) 2026 Aaqil101.

Lifeline is free software licensed under the [GNU General Public License v3.0 or later](LICENSE).
