# Dashboard

The dashboard is opt-in. Under **Notes → Dashboard**, choose **Dashboard location**:

| Choice | Result |
| --- | --- |
| **Off** | No dashboard. If `Dashboard.md` already exists, it becomes a short note saying the dashboard is off. |
| **Note** | `Dashboard.md` at the top of the output folder. It is searchable, linkable, and queryable. |
| **Tab** | A workspace tab only. If `Dashboard.md` already exists, it becomes a short pointer note. |

The dashboard no longer needs the community [Dataview](https://github.com/blacksmithgu/obsidian-dataview) plugin. Lifeline renders it itself. The note and tab are native, so there is no script or styles folder to configure.

The tab opens from the dashboard ribbon icon or **Lifeline: Open dashboard**. It follows the same live updates as the note, and reveals or opens note tabs for internal links instead of replacing the dashboard.

## The note

In Note mode, `Dashboard.md` holds frontmatter and one `lifeline-dashboard` block. There are no headings, because the hero carries the title.

```yaml
type: lifeline-dashboard
last_synced: 2026-12-04T09:00:00
channel_count: 76
playlist_count: 12
video_count: 481
```

The block is empty in the file. Lifeline draws the panels from its own sync state, so an open dashboard follows a sync or a settings change without a manual refresh. Its frontmatter stays queryable with Dataview like any other note.

## Header

The hero shows:

- The title and a status badge: **Synced**, **Synced with issues**, **Sync failed**, or **Never synced**.
- The last sync line with counts.
- KPI chips for channels, playlists, videos, and **New since sync**.
- The first three chips open Channels.md or scroll to the playlists panel.

### Hero banner

By default, the hero shows the top four channel banners in a mosaic. Under **Dashboard → Hero banner**, you can pick one channel instead, and its banner fills the hero.

**Banner crop** sets which part of a wide banner stays in view. Click a point on the preview, or focus it and use the arrow keys (Shift for bigger steps, Home to recenter). Both settings apply without a sync.

## Panels

Two panels sit under the hero, side by side:

- **New since last sync** lists videos added on or after the last sync date.
- **Needs attention** lists playlists with unavailable entries, plus removed entries while a playlist is in **Count only** mode. It shows **All clear** when there are none.

Removed bullets are never listed or counted as videos.

The feed follows **Shorts in views** under **Views in notes**. Hide Shorts or Only Shorts filters the video rows before the **Feed entries** limit, the **New since sync** chip counts the same filtered list, and every Short row shown carries a small Shorts tag. New playlist rows are never filtered.

### Playlists

A **Table / Cards** pill toggle:

- Cards show the newest playlists with covers.
- Table lists them alphabetically, with Watch Later pinned first.
- Both modes stop at **Playlist cards** (default 6).
- The two liked notes are excluded from this panel, the new-since-sync feed, and the playlist and video counts.

### Top channels

The same toggle:

- Cards show banner, avatar, handle, and counts.
- Table lists channels by subscribers.
- Both modes stop at **Top channels** (default 10).

## Panel toggles and limits

Four toggles under **Notes → Dashboard** turn each panel on or off:

- **New since last sync card**
- **Needs attention card**
- **Playlists card**
- **Top channels by subscribers**

| Limit | Default | Controls |
| --- | --- | --- |
| **Feed entries** | 8 | New-since-sync list |
| **Attention entries** | 6 | Needs-attention list |
| **Playlist cards** | 6 | Playlist cover cards |
| **Top channels** | 10 | Top channel cards |

Counts are formatted like YouTube (`109M`, `4.67K`). Hover a number to see the full value.

## Refreshing and opening

The dashboard repaints after every sync, and section, limit, hero, and crop changes take effect immediately.

- In Note mode, rewrite the note with **Create dashboard note**, **Refresh dashboard note**, or the refresh icon on the Dashboard sub-page.
- In Tab mode, open the tab from the dashboard ribbon icon, **Lifeline: Open dashboard**, or the tab icon on the Dashboard sub-page.

The dashboard makes no API calls of its own and writes no script or stylesheet into the vault.

## Related pages

- [Settings](Settings)
- [Views in notes](Views-in-notes)
- [What gets written](What-gets-written)
- [Syncing and quota](Syncing-and-quota)
