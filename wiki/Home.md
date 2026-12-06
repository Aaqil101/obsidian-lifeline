Back up your YouTube subscriptions, playlists, and Watch Later list into Markdown notes in your Obsidian vault. Because accounts get banned, but vaults don't.

Lifeline is a **desktop-only** Obsidian plugin. It uses the YouTube Data API v3 with your own Google OAuth credentials, so your quota and your data stay under your control.

## What It Backs Up

- **Channels.md**: every channel you are subscribed to, as Dataview-queryable fields.
- **Playlists/\*.md**: one note per playlist you choose to back up.
- **Watch Later.md**: a dedicated note for the playlist you use as your watch-later substitute.
- **Liked Videos.md** and **Liked Music.md**: opt-in backups of the thumbs-up list and YouTube Music's liked songs.
- **Dashboard.md**: an opt-in native dashboard over your backup.
- **sync-log.json** in the plugin folder: the most recent 200 sync runs.

All output is plain Markdown inside your vault. There are no proprietary formats and no databases. Lifeline never downloads videos and has no telemetry.

## Start Here

| I want to… | Read |
| --- | --- |
| Install Lifeline | [Installation](Installation) |
| Create my own Google credentials | [Google Cloud setup](Google-Cloud-setup) |
| Connect Lifeline to YouTube | [Connect Obsidian](Connect-Obsidian) |
| Understand the settings | [Settings](Settings) |
| Learn what lands in my vault | [What gets written](What-gets-written) |
| Manage playlists and removed videos | [Playlists](Playlists) |
| Turn on the dashboard | [Dashboard](Dashboard) |
| Change how notes look | [Views in notes](Views-in-notes) |
| Download avatars and thumbnails | [Images in notes](Images-in-notes) |
| Query the backup with Dataview | [Dataview recipes](Dataview-recipes) |
| Check quota and sync behaviour | [Syncing and quota](Syncing-and-quota) |
| Fix a problem | [Troubleshooting](Troubleshooting) |
| Upgrade an older install | [Upgrading](Upgrading) |

## Why

YouTube accounts get terminated, playlists get emptied, and videos disappear without notice. Your Obsidian vault is local and under your control. Lifeline keeps a durable record of what you watched and organized, as plain text, in your vault.

## Project

- [Source repository](https://github.com/Aaqil101/obsidian-lifeline)
- [Sponsor Lifeline](https://github.com/sponsors/Aaqil101)
- [Releases](https://github.com/Aaqil101/obsidian-lifeline/releases)
- [Issues](https://github.com/Aaqil101/obsidian-lifeline/issues)
- [Obsidian community catalog](https://community.obsidian.md/plugins/lifeline)
- [Licence](https://github.com/Aaqil101/obsidian-lifeline/blob/master/LICENSE)
