# What gets written

Lifeline writes plain Markdown into your vault. Folder names are configurable, so the tree below uses the default output folder as an example.

```
95 - Notes/YouTube/                  # Output folder
├── Channels.md                      # the channels view (the entries sit here with views off)
├── Channels.data.md                 # the channel entries, while Views in notes is on
├── Dashboard.md                     # opt-in home note, rendered natively
├── Watch Later.md                   # your watch-later substitute playlist
├── Watch Later.data.md              # its entries, while Views in notes is on
├── Liked Videos.md                  # opt-in: the thumbs-up list
├── Liked Videos.data.md             # its entries, while Views in notes is on
├── Liked Music.md                   # opt-in: YouTube Music's liked songs
├── Liked Music.data.md              # its entries, while Views in notes is on
├── Playlists/
│   ├── Favorites.md
│   ├── Favorites.data.md
│   └── Watched later.md
├── thumbnails/                      # Images folder: video thumbnails, one sub-folder per playlist
│   └── Favorites/
├── avatars/                         # Images folder: channel avatars, downloaded channels only
└── banners/                         # Images folder: channel banners

.obsidian/plugins/lifeline/
├── data.json                        # settings and collected playlist IDs (no secrets)
├── sync-log.json                    # the most recent 200 sync runs
└── state/                           # sync state, one file per concern (no secrets)
    ├── channels.json                # subscriptions and their statistics
    ├── playlists.json               # tracked playlists and every video ever seen
    ├── faces.json                   # cached avatars for unsubscribed playlist owners
    ├── runtime.json                 # last sync status and time
    └── purged.json                  # the removed-video archive
```

The **Images folder** defaults to the output folder, so its images land in `95 - Notes/YouTube/thumbnails/`, `avatars/`, and `banners/`.

## Where the entries live

With **Views in notes** on, a generated note keeps its frontmatter, its heading, and its view block, and its bullets move into a companion data note beside it: `Channels.md` with `Channels.data.md`, `Playlists/Favorites.md` with `Playlists/Favorites.data.md`.

That is what keeps a note fast to open. A note holding a few hundred field-heavy bullets costs Obsidian 150 to 250 ms to render on every open, before the view even runs, because the whole body is parsed. With the bullets in the companion, opening the note renders one view, and the view reads the entries from the companion with its own parser.

- The companion carries `type: lifeline-data` and, for a playlist, the same `playlist_id`. It holds exactly the bullets the visible note would otherwise carry, chunked the same way.
- Dataview queries about channels and videos target the companion, for example `FROM "95 - Notes/YouTube" WHERE type = "lifeline-data"`. Counts, dates, `removed_mode`, and `saved` stay on the visible note.
- The Dashboard reads both: counts from the visible note, rows from the companion.
- Turning **Views in notes** off folds the bullets back into the note and deletes the companion, either immediately when you switch the toggle off or on the next sync.
- An install with **Views in notes** off keeps the old single-file layout, byte for byte.

## Channels.md entries

Each channel is one list item with Dataview inline fields:

```markdown
- [channel:: [Blender Guru](https://www.youtube.com/channel/UCxyz)] [id:: UCxyz] [subscribed_on:: 2024-05-06] [first_seen:: 2024-05-07] [last_seen:: 2026-10-30] [status:: active] [handle:: @blenderguru] [subscribers:: 4670000] [videos:: 1200] [views:: 109000000] [country:: NL]
```

- Each field except the channel link is a checkbox under **Notes → Channels.md fields**: Channel ID, Subscribed on, First seen and last seen, Status, Handle, Subscribers, Videos, Views, Country, Avatar, and Banner. The **Reset** icon restores the defaults.
- Subscribers, Videos, Views, and Country need one statistics request per 50 channels while any of them is on. Avatar and Banner ride the same request, so it also runs while either image field is on.
- `subscribed_on` follows the [journal rule](#journal-links).

Channels.md frontmatter carries `type: lifeline-channels`, `channel_count`, and `last_synced`.

## Playlist entries

Each video is a single list item with Dataview inline fields:

```markdown
- [title:: [Video Title](https://www.youtube.com/watch?v=abc123)] [channel:: [Blender Guru](https://www.youtube.com/channel/UCxyz)] [date:: 2026-01-05]
```

- `date` is the day the video was added to the playlist.
- Every playlist note, Watch Later and the two liked notes included, has a `url` frontmatter field that opens its list on YouTube.
- `saved: true` in frontmatter means the playlist was saved from another channel. `saved: false` means you created it. The owner channel decides the label, not the import path, so a playlist collected from the same page can still read `saved: false`.
- Only watchable videos get a bullet, except for removed videos in **Keep** mode. Private and deleted videos stay in `state/playlists.json`, so the backup keeps them. The frontmatter reports them as `unavailable_count` and `removed_count`. Both are always present. In **Count only** mode, `video_count - unavailable_count - removed_count` gives the number of bullets. A video that is both removed and unavailable counts once, under `removed`, and never gets a bullet.
- Age-restricted videos are blurred automatically by default, and any videos you list under **Blurred thumbnails** are blurred too. A video that is blurred for either reason carries `[sensitive:: true]`. Turning off **Blur age-restricted videos** keeps that field on age-restricted bullets but leaves them unblurred.

A playlist note has this frontmatter:

```yaml
type: lifeline-playlist
playlist_id: PL...
url: https://www.youtube.com/playlist?list=PL...
title: Favorites
video_count: 120
unavailable_count: 2
removed_count: 1
removed_mode: keep
saved: false
last_synced: 2026-12-04T09:00:00
```

Liked notes use `type: lifeline-liked` and otherwise keep the same fields.

## Liked videos and Liked music

Two opt-in toggles under **Playlists → Backed-up playlists → System lists** back up the lists YouTube gives you no export for:

- **Liked Videos** (`LL`) writes `Liked Videos.md` from the thumbs-up list.
- **Liked Music** (`LM`) writes `Liked Music.md` from YouTube Music's liked songs.

Both are off by default. They are read through the same `playlistItems.list` path as any other playlist, so every bullet keeps a real `date` from the day the item was added. Removed entries, Shorts fields, video bullet fields, thumbnails, and channel faces all behave exactly as they do in a playlist note. Their frontmatter type is `lifeline-liked`, which keeps them out of the Dashboard's playlist count, playlists panel, and new-since-sync feed.

The two ids are undocumented, so Google could refuse them without notice. A refusal costs that one list for that run; the other lists still sync, and the existing note stays on disk. Turning a toggle off stops the fetch and leaves the note as a backup.

## Removed videos

A video that leaves a playlist upstream stays in `state/playlists.json` as part of the backup. **Playlists → Removed videos in notes** decides what the note does with it:

```markdown
- [title:: [Video Title](https://www.youtube.com/watch?v=abc123)] [channel:: [Blender Guru](https://www.youtube.com/channel/UCxyz)] [date:: 2026-01-05] [removed:: true] [removed_on:: 2026-02-14]
```

- **Keep** (default): the removed video stays in the note as a bullet after the live videos, marked `removed` and, when known, `removed_on`. Every other field stays as it was, the thumbnail is never downloaded again, and any local thumbnail already on disk is deleted. The bullet then carries `thumbnail_url` only, so its picture still draws online.
- **Count only**: the bullet disappears and only `removed_count` reports it.

Frontmatter records the resolved choice as `removed_mode: keep` or `removed_mode: count`. The full workflow, including per-playlist overrides, purge, restore, and the archive, is on [Playlists](Playlists).

## Shorts

**Identify Shorts** under **Notes** classifies each playlist and Watch Later video while it syncs and adds two fields to the bullet:

```markdown
- [title:: [Video Title](https://www.youtube.com/watch?v=abc123)] [channel:: [Blender Guru](https://www.youtube.com/channel/UCxyz)] [date:: 2026-01-05] [duration:: 179] [short:: true]
```

- `duration` is the video's length in whole seconds, so Dataview can sort by it as a number. The views format it for reading.
- `short` is written only for a Short. A regular video carries no `short` field, and a video the classifier could not place carries neither `short` nor a guess.

While **Video thumbnails** is set to **Download**, a Short keeps only `thumbnail_url`: its landscape frame is cropped in every layout, so Lifeline never fetches a file for one and deletes any copy an earlier version saved. The picture still draws, from Google. A video the classifier has not placed yet may be downloaded once, then removed on the sync that identifies it.

There are three choices:

- **Confirm with YouTube** (default): a video longer than 3 minutes is a regular video with no request at all. Anything shorter is looked up once on `youtube.com`, where the page itself says whether it is a Short. This makes one full page request per video under 3 minutes. It costs no API quota, the answer is cached in `state/playlists.json`, and each video is requested at most once (an unclear page is retried on a later sync). At most 50 pages are fetched per sync, a fraction of a second apart, so a long list of Shorts fills in over several runs. Answers are saved as they arrive, so a sync you interrupt keeps the ones it already checked.
- **Up to 3 minutes**: length only, no request. YouTube-labelled Shorts run up to 3 minutes, so this catches them, but an ordinary video under 3 minutes is mislabelled. Use it when you want a filter without the page requests.
- **Off**: no fields, no requests, and the next sync strips both fields from the bullets.

The first sync that looks a video up raises one notice naming this setting, then never again. Changing the choice needs one sync to add or strip the fields. The fields are written whether or not **Views in notes** is on: the note carries the data, and the view only draws it.

## Video bullet fields

**Video bullet fields** under **Notes** adds optional facts to playlist and Watch Later bullets. All three are on by default, so a fresh install records them; turning one off strips its field on the next sync. An existing vault picks up the defaults on upgrade and rewrites its playlist notes once on the next sync:

```markdown
- [title:: [Video Title](https://www.youtube.com/watch?v=abc123)] [channel:: [Blender Guru](https://www.youtube.com/channel/UCxyz)] [date:: 2026-01-05] [published:: 2024-05-03] [blocked:: true]
```

- **Upload date** writes `published`, the video's own upload date (not the date it was added to the playlist). It is plain ISO text and never a journal link, because an upload date is almost always in the past. The views show it beside the channel: next to the channel name on Cinema cards and in Ticket rows, and as a **Published** column in Ledger.
- **Region blocks** writes `blocked` only when the video is blocked effectively everywhere: an allowlist, or a block list covering at least 200 countries. YouTube does not say which country you are in, so a partial block writes nothing rather than a badge that means nothing.
- **Live and upcoming** writes `live` for a running stream and `upcoming` for a premiere. Neither is classified as a Short, and neither carries a duration: a live video has no length yet.

Duration and `short` are deliberately not part of this checklist. They follow **Identify Shorts**, and a second switch over the same fields would silently do nothing.

The note views draw `blocked` as a red **Blocked** badge and `upcoming` as an amber **Upcoming** badge in Cinema, Ticket, and Ledger. `live` is not drawn.

## Long notes

**Long-note chunking** under **Notes** keeps notes with thousands of bullets responsive. Obsidian renders a Markdown list as one block in a single shot and keeps it in the DOM, so one giant bullet list makes a note slow to open and scroll. Lifeline writes the bullets as independent lists every N items instead, which lets the reading view load and unload the note in blocks.

- The default is 200 items. Enter a whole number from 25 to 1000, or `0` to turn chunking off and keep one list.
- The chunks use alternating Markdown markers (`-`, `*`, `+`) with no blank line or visible separator, so the note still reads as one continuous list. Reading view spacing between chunks is collapsed, and Live Preview is unaffected.
- The change applies on the next sync. Every bullet is still a normal list item, so `file.lists`, the note views, the Dashboard, and Dataview queries are unchanged. With **Views in notes** on, the chunking applies to the companion data note, which is where the bullet list now sits.
- Setting it to `0` restores the single-list output on the next sync.

## Journal links

**Journal folder** under **Notes** is required. It controls whether a bullet's date becomes a wikilink:

- A date becomes `[[YYYY-MM-DD]]` only when that day's note exists somewhere under the journal folder, or when the date is today or later.
- If the journal folder is blank, sync stops until you set one. If the folder or the day's note does not exist, the date stays plain text.

Dated fields are the playlist `date` and Watch Later `date`, `removed_on` on a removed bullet, plus Channels.md `subscribed_on`. `first_seen` and `last_seen` are sync bookkeeping and never link. The check runs at sync time, so the next sync after a daily note appears updates the links.

## Note types

| Note | Frontmatter `type` | Purpose |
| --- | --- | --- |
| Channels.md | `lifeline-channels` | Subscriptions and their fields. |
| Playlist note | `lifeline-playlist` | One playlist's videos. |
| Liked note | `lifeline-liked` | Liked Videos or Liked Music. Kept out of Dashboard playlist counts. |
| Companion data note | `lifeline-data` | The bullet block, while Views in notes is on. |
| Dashboard.md | `lifeline-dashboard` | The native dashboard note. |

## Related pages

- [Playlists](Playlists)
- [Views in notes](Views-in-notes)
- [Dashboard](Dashboard)
- [Images in notes](Images-in-notes)
- [Dataview recipes](Dataview-recipes)
