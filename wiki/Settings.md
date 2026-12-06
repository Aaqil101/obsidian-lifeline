The settings tab has six groups. Rows with a chevron open a subpage. Settings are stored in `data.json` in the plugin folder; secrets are stored separately in the system keychain.

## Google Account

| Row | What it does |
| --- | --- |
| Connection status | Shows **Connected** or **Not connected**, with **Authenticate with Google** or **Reauthenticate**. |
| **Google credentials** | Subpage for the Google client ID and client secret, with a **Security notes** button. |

See [Connect Obsidian](Connect-Obsidian).

## Notes

| Row | What it does |
| --- | --- |
| **Output folder** | Required folder for generated notes. Sync asks for it if blank. A path that does not exist is created. |
| **Journal folder** | Required folder for daily notes. Dated bullets wikilink to a day's note only when that note exists there, or when the date is today or later. A blank folder stops sync. |
| **Identify Shorts** | Classifies playlist and Watch Later videos as Shorts. Choices: **Confirm with YouTube** (default), **Up to 3 minutes**, and **Off**. See [What gets written](What-gets-written#shorts). |
| **Long-note chunking** | Splits a long bullet list every N items. Default 200. Enter 25 to 1000, or `0` to turn it off. See [What gets written](What-gets-written#long-notes). |
| **Video bullet fields** | Subpage with **Upload date**, **Region blocks**, and **Live and upcoming**, all on by default. See [What gets written](What-gets-written#video-bullet-fields). |
| **Views in notes** | Subpage for the native note views, per-note-type layouts, Shorts and Removed filters, sort order, and paging. See [Views in notes](Views-in-notes). |
| **Channels.md fields** | Subpage with one checkbox per channel field, plus a **Reset** icon. See [What gets written](What-gets-written#channelsmd-entries). |
| **Dashboard** | Subpage for **Dashboard location**, **Hero banner**, **Banner crop**, panel toggles, and limits. See [Dashboard](Dashboard). |

## Images

| Row | What it does |
| --- | --- |
| **Channel avatars and banners** | Off, Link, or Download. Adds `avatar_url` and `banner_url`, and local `avatar` and `banner` fields when downloaded. |
| **Video thumbnails** | Off, Link, or Download. Adds `thumbnail_url`, And a local `thumbnail` field when downloaded. |
| **Blurred thumbnails** | Video links or IDs to blur, separated by spaces, commas, or new lines. |
| **Blur age-restricted videos** | On by default. Turning it off keeps `[sensitive:: true]` on age-restricted bullets but stops the blur. |
| **Images folder** | Shown only while one of the image modes is Download. Leave empty to keep images under the output folder. |

See [Images in notes](Images-in-notes).

## Playlists

| Row | What it does |
| --- | --- |
| **Backed-up playlists** | Subpage listing **Created by me**, **Saved from other channels**, **System lists**, and **Not resolved yet**, with one toggle per playlist. It also holds **Add missing saved playlists**. |
| **Watch later playlist** | Picks the playlist Lifeline writes to `Watch Later.md`. |
| **Removed videos in notes** | Global mode for videos that leave a playlist: **Keep** (default) or **Count only**. |
| **Removed videos** | Subpage with per-playlist overrides, purge, and restore controls, and **Clear archive**. |

See [Playlists](Playlists).

## Sync

| Row | What it does |
| --- | --- |
| **Sync interval (minutes)** | How old the last successful sync must be before the automatic check syncs again. Checked every minute while Obsidian is open. Minimum 10 minutes. Default 360 (6 hours). |
| **Quota soft limit** | Warning threshold in YouTube API units. Default 8000. A run over it completes with a warning. |
| **Sync now** | Starts a sync immediately. |

See [Syncing and quota](Syncing-and-quota).

## Support

| Row | What it does |
| --- | --- |
| **Support Lifeline** | Subpage with **Sponsor on GitHub**, **Report a problem**, **Release notes**, and the running version. |

Lifeline shows a one-time support prompt after an update, and nothing is fetched or sent until you select a link button.

## Related Pages

- [Connect Obsidian](Connect-Obsidian)
- [What gets written](What-gets-written)
- [Views in notes](Views-in-notes)
- [Dashboard](Dashboard)
- [Images in notes](Images-in-notes)
- [Playlists](Playlists)
- [Syncing and quota](Syncing-and-quota)
