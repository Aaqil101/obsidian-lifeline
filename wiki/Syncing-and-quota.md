# Syncing and quota

## Starting a sync

- **Manual:** command palette → **Lifeline: Sync now**, the ribbon icon (tooltip: **Sync YouTube backup**), or **Sync now** under **Sync** in settings.
- **Automatic:** on Obsidian startup, Lifeline syncs once if the last successful sync is older than **Sync interval (hours)** (default 20). This is **not a background scheduler**, so nothing syncs while Obsidian is closed.

## Status bar

The status bar shows ✓, ⚠, or ✗ and the time of the last sync.

- Select it to open the sync log.
- Hover for a summary of channels, playlists, videos, quota units, and error kinds.

## Sync log

The **Open sync log** command and the status bar both open it. It is a read-only view of `sync-log.json` in the plugin folder.

- Each run appends an entry, including failed runs.
- The log is capped at the most recent 200 runs.
- A run where one resource fails still syncs everything else. Errors are recorded per resource and shown in the log and as a notice.
- A run that goes over **Quota soft limit** still completes. It is marked with a warning.

## Quota

The YouTube Data API allows 10,000 units per day by default. The quota resets at midnight Pacific time. Lifeline counts units for each successful request, and each list call costs 1 unit.

A sync costs roughly:

| Work | Cost |
| --- | --- |
| Subscriptions | 1 unit per 50 subscribed channels |
| Created playlists | 1 unit per 50 playlists |
| Imported playlist IDs | 1 unit per 50 IDs |
| Playlist contents | 1 unit per 50 videos in each tracked playlist, including Watch Later and either liked list |
| Channel statistics | 1 unit per 50 channels, but only while a Subscribers, Videos, Views, or Country field is on, or a channel image field is on |
| Playlist-owner faces | 1 unit per 50 channels, only while **Channel avatars and banners** is on, and only for missing faces |
| Age ratings | 1 unit per 50 new videos, only while **Video thumbnails** is on |

A playlist of 120 videos costs 3 units. Image downloads cost no quota.

### Quota soft limit

**Quota soft limit** (default 8000) is a warning threshold, not a hard stop. A run over it completes and reports a warning. Set a lower value to be warned earlier.

## No background scheduler

Lifeline runs at startup when a sync is due, or when you start one. It does not run while Obsidian is closed.

## Related pages

- [Settings](Settings)
- [Troubleshooting](Troubleshooting)
- [Security and privacy](Security-and-privacy)
