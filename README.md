# Lifeline

Back up your YouTube subscriptions, playlists, and Watch Later list into Markdown notes in your Obsidian vault. Because accounts get banned, but vaults don't.

Lifeline is a **desktop-only** Obsidian plugin that exports:

- **Channels.md**: every channel you're subscribed to, as Dataview-queryable fields
- **Playlists/\*.md**: one note per playlist you choose to back up
- **Watch Later.md**: a dedicated note for the playlist you use as your watch-later substitute
- **Liked Videos.md** and **Liked Music.md**: opt-in backups of the thumbs-up list and YouTube Music's liked songs
- **sync-log.json** (in the plugin folder): a record of every sync run, capped at the most recent 200

All output is plain Markdown inside your vault. There are no proprietary formats and no databases. Every entry is a record you can query with Dataview.

Lifeline never downloads videos and has no telemetry.

## Why

YouTube accounts get terminated, playlists get emptied, and videos disappear without notice. Your Obsidian vault is local and under your control. Lifeline keeps a durable record of what you watched and organized, as plain text, in your vault.

## Install

Lifeline is listed in the Obsidian community catalog: [community.obsidian.md/plugins/lifeline](https://community.obsidian.md/plugins/lifeline).

### Option A: Community plugins browser (recommended)

1. Open **Settings → Community plugins** and make sure restricted mode is off.
2. Select **Browse**, search for **Lifeline**, and install it.
3. Enable **Lifeline**.

### Option B: BRAT

Use this to test a beta build before it reaches the community catalog.

1. Install [BRAT](https://github.com/TfTHacker/obsidian-brat) from the community plugins browser.
2. Open **Settings → BRAT → Add beta plugin** and enter `Aaqil101/obsidian-lifeline`.
3. Enable **Lifeline** under **Settings → Community plugins**.

### Option C: Manual

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/Aaqil101/obsidian-lifeline/releases/latest).
2. Copy them into `<YourVault>/.obsidian/plugins/lifeline/`.
3. Reload Obsidian and enable **Lifeline** under **Settings → Community plugins**.

## Google Cloud setup

Lifeline uses the YouTube Data API v3 with your own OAuth credentials, so your quota and your data stay under your control. Google calls this area the **Google Auth Platform**. Older guides call it the **OAuth consent screen** and **Credentials** pages. It is the same setup under renamed menus.

1. Go to the [Google Cloud Console](https://console.cloud.google.com/) and create a new project (any name, for example "Lifeline").
2. Enable the API: open the [YouTube Data API v3 library page](https://console.cloud.google.com/apis/library/youtube.googleapis.com) and select **Enable**.
3. Configure the app:
   - Open the [Google Auth Platform](https://console.cloud.google.com/auth/overview) (**APIs & Services → Google Auth Platform**).
   - Under **Branding**, fill in the app name, a support email, and a developer contact email.
   - Add `github.com` under **Authorized domains**. Then set **Application home page** and **Application privacy policy link** to `https://github.com/Aaqil101/obsidian-lifeline`. The repository describes Lifeline, and its **Security & privacy** section is the policy, which Google requires to be hosted on the same domain as the home page. Leave **Application Terms of Service link** blank.
   - Under **Audience**, add yourself under **Test users**. The user type is **External**.
   - **Important:** while the app is in *Testing* mode, Google **expires refresh tokens after 7 days**. Blank Branding links keep **Publish app** disabled, so the app cannot leave *Testing* until the fields above are saved. Then select **Publish app** under **Audience** and confirm. The confirmation mentions verification because Lifeline requests a sensitive YouTube scope. Verification is not required for personal use, and the unverified-app warning appears once during authorization. If you authenticated before publishing, select **Re-authenticate** afterward so the refresh token is issued in production.
4. Create the client:
   - Open the [Clients page](https://console.developers.google.com/auth/clients) and select **Create client** (or **Create OAuth client** on the OAuth overview).
   - Application type: **Desktop app**, not **Web application**.
   - Select **Create**, then copy the **Client ID** and **Client secret** from the popup right away.
   - **The client secret is shown only once.** Google stores it hashed, so later you only see its last 4 characters. If you lose it, open your client on the **Clients** page and select **Add secret** to create a replacement.

If authorization later fails with a `deleted_client` error, Google has deleted your client after six months of inactivity ([details](https://support.google.com/cloud/answer/6158849#unused-client-deletion)). Create a new client and update the stored secret.

## Connect Obsidian

1. Open **Settings → Lifeline**. The **Google account** group shows **Not connected** until you authenticate.
2. Select the chevron row **Google credentials**.
3. Next to **Google client ID**, select **Create a new secret**. Obsidian's dialog asks for two different things:
   - **Secret ID**: a local nickname for the keychain entry, using lowercase letters, digits, and dashes. Use `lifeline-client-id`, the name Lifeline uses by default.
   - **Secret value**: paste Google's **Client ID** here, the value that ends in `.apps.googleusercontent.com`. Do not put it in **Secret ID**: the dots are rejected as invalid characters.
4. Next to **Google client secret**, repeat with `lifeline-client-secret` as the **Secret ID** and Google's **Client secret** in **Secret value**.
5. Both values are kept in your system keychain through Obsidian's secret storage. They are never written to a file in your vault. `data.json` stores only the secret names and your preferences.
6. Go back to **Settings → Lifeline**, select **Authenticate with Google**, and approve read-only YouTube access. The row then reads **Connected** and the button becomes **Re-authenticate**.
7. Under **Notes**, set **Output folder** (required; sync asks you to set it if blank). Folder fields suggest matches as you type, or you can select the folder icon to browse. A path that does not exist yet is fine, because the sync creates it.
8. Under **Playlists**, optionally set **Watch later playlist**. Open **Backed-up playlists** to see the playlists you created and the ones you saved from other channels in separate groups, and toggle any you don't want backed up. Everything is backed up by default on the first sync. The refresh icon reloads the list. For playlists the API misses, expand **Add missing saved playlists**; see [Saved playlists](#saved-playlists).
9. Optionally open **Notes → Dashboard** and turn on **Dashboard note**. See [Dashboard note](#dashboard-note).
10. Select **Sync now** under **Sync**, use the ribbon icon, or run the command **Lifeline: Sync now**.

## Settings reference

The settings tab has five groups. Chevron rows open sub-pages.

| Group | Rows |
| --- | --- |
| **Google account** | Connection status and **Authenticate with Google** / **Re-authenticate**. Sub-page **Google credentials**: Google client ID, Google client secret, and a **Security notes** button. |
| **Notes** | **Output folder**, **Journal folder**, **Identify Shorts**, sub-page **Video bullet fields**, sub-page **Views in notes**, **Styles folder**, **Script folder**, sub-page **Channels.md fields**, sub-page **Dashboard**. |
| **Images** | **Channel avatars and banners**, **Video thumbnails** (each Off, Link, or Download), **Blurred thumbnails**, and **Images folder** (shown only while one of the two modes is Download). |
| **Playlists** | Sub-page **Backed-up playlists**, **Watch later playlist**, **Removed videos in notes**, and sub-page **Removed videos**. |
| **Sync** | **Sync interval (hours)** (default 20), **Quota soft limit** (default 8000), and **Sync now**. |

Each sub-page has its own rows, described below.

## Saved playlists

The API returns the playlists you *created*. It can miss playlists you *saved* from other channels, so Lifeline can also collect those IDs from the YouTube page itself. Expand **Add missing saved playlists** under **Playlists → Backed-up playlists**; there are two ways to fill it:

1. **Console steps (works everywhere).** The section has four numbered steps for opening `youtube.com/feed/playlists`, opening DevTools, and pasting the script. Select **Select collector script** to highlight it, then press **Ctrl+C**; expand **Show the collector script** to copy it by hand. The plugin never touches the clipboard itself. The script scrolls the page to the end, skips Watch Later, Liked videos, and radio/mix links, and prints a JSON array of IDs. Paste that array into **Paste the copied array**. Plain lists and mixed text also parse. The count line shows how many IDs were found. Select **Add to backed-up playlists** to save them.
2. **Web viewer (desktop only).** The **Web viewer** card has **Open in Web viewer**, which opens the playlists page in Obsidian's built-in **Web viewer** core plugin. Enable that plugin under **Settings → Core plugins** if it is off. Lifeline never enables core plugins itself. Sign in there in your own browser session, then select **Collect from tab**. Lifeline runs the same collector in that tab and adds the IDs. If Google asks for sign-in inside that tab, Lifeline stops and asks you to sign in there yourself.

Imported IDs are stored in `data.json`. They join the matching group on the same page, **Created by me** or **Saved from other channels**, once their title resolves. An ID that the latest list did not resolve stays under **Not resolved yet** until the next sync retries it, and each imported row has a trash button that forgets the import and stops backing it up. Lifeline never handles your Google login, and the collector never reads cookies or storage.

## What gets written

Default layout. Folder names are configurable, as noted in each comment.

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
├── avatars/                         # Images folder: channel avatars, downloaded channels only (Download mode)
└── banners/                         # Images folder: channel banners (Download mode)

98 - Organize/Scripts/               # Script folder
├── lifeline-channels.js             # draws the Channels.md view (opt-in)
├── lifeline-playlists.js            # draws the playlist-note views (opt-in)
├── lifeline-watchlater.js           # draws the Watch Later.md view (opt-in)
├── lifeline-liked.js                # draws the Liked Videos.md view (opt-in)
└── lifeline-liked-music.js          # draws the Liked Music.md view (opt-in)

98 - Organize/Styles/                # Styles folder
├── lifeline-channels.css            # read by the Channels.md view (opt-in)
├── lifeline-playlists.css           # read by the playlist-note views (opt-in)
├── lifeline-watchlater.css          # read by the Watch Later.md view (opt-in)
├── lifeline-liked.css               # read by the Liked Videos.md view (opt-in)
└── lifeline-liked-music.css         # read by the Liked Music.md view (opt-in)

.obsidian/plugins/lifeline/
├── data.json                        # settings and collected playlist IDs (no secrets)
├── sync-log.json                    # the most recent 200 sync runs
└── state/                          # sync state, one file per concern (no secrets)
    ├── channels.json                # subscriptions and their statistics
    ├── playlists.json               # tracked playlists and every video ever seen
    ├── faces.json                   # cached avatars for unsubscribed playlist owners
    ├── runtime.json                 # last sync status and time
    └── purged.json                  # the removed-video archive
```

The Images folder defaults to the output folder, so its images land in `95 - Notes/YouTube/thumbnails/`, `avatars/`, and `banners/`. Lifeline writes the scripts and stylesheets only when the features that use them are on.

### Where the entries live

With **Views in notes** on, a generated note keeps its frontmatter, its heading, and its view block, and its bullets move into a companion data note beside it: `Channels.md` with `Channels.data.md`, `Playlists/Favorites.md` with `Playlists/Favorites.data.md`.

That is what keeps a note fast to open. A note holding a few hundred field-heavy bullets costs Obsidian 150 to 250 ms to render on every open, before the view even runs, because the whole body is parsed. With the bullets in the companion, opening the note renders one view, and the view reads the entries from the companion through Dataview's index.

- The companion carries `type: lifeline-data` and, for a playlist, the same `playlist_id`. It holds exactly the bullets the visible note would otherwise carry, chunked the same way.
- Dataview queries about channels and videos target the companion, for example `FROM "95 - Notes/YouTube" WHERE type = "lifeline-data"`. Counts, dates, `removed_mode`, and `saved` stay on the visible note.
- The Dashboard reads both: counts from the visible note, rows from the companion.
- Turning **Views in notes** off folds the bullets back into the note and deletes the companion, either immediately when you switch the toggle off or on the next sync.
- An install with **Views in notes** off keeps the old single-file layout, byte for byte.

### Channels.md entries

Each channel is one list item with Dataview inline fields:

```markdown
- [channel:: [Blender Guru](https://www.youtube.com/channel/UCxyz)] [id:: UCxyz] [subscribed_on:: 2024-05-06] [first_seen:: 2024-05-07] [last_seen:: 2026-10-30] [status:: active] [handle:: @blenderguru] [subscribers:: 4670000] [videos:: 1200] [views:: 109000000] [country:: NL]
```

- Each field except the channel link is a checkbox under **Notes → Channels.md fields**: Channel ID, Subscribed on, First seen & last seen, Status, Handle, Subscribers, Videos, Views, Country, Avatar, and Banner. The **Reset** icon restores the defaults.
- Subscribers, Videos, Views, and Country need one statistics request per 50 channels while any of them is on. Avatar and Banner ride the same request, so it also runs while either image field is on.
- `subscribed_on`, and the date fields below, follow the [journal rule](#journal-links).

### Playlist entries

Each video is a single list item with Dataview inline fields:

```markdown
- [title:: [Video Title](https://www.youtube.com/watch?v=abc123)] [channel:: [Blender Guru](https://www.youtube.com/channel/UCxyz)] [date:: 2026-01-05]
```

- `date` is the day the video was added to the playlist.
- Every playlist note, Watch Later and the two liked notes included, has a `url` frontmatter field that opens its list on YouTube.
- `saved: true` in frontmatter means the playlist was saved from another channel. `saved: false` means you created it. The owner channel decides the label, not the import path, so a playlist collected from the same page can still read `saved: false`.
- Only watchable videos get a bullet, except for removed videos in **Keep** mode (see below). Private and deleted videos stay in `state/playlists.json`, so the backup keeps them. The frontmatter reports them as `unavailable_count` and `removed_count`. Both are always present. In **Count only** mode, `video_count - unavailable_count - removed_count` gives the number of bullets. A video that is both removed and unavailable counts once, under `removed`, and never gets a bullet.
- Age-restricted videos are blurred automatically by default, and any videos you list under **Blurred thumbnails** are blurred too. A video that is blurred for either reason carries `[sensitive:: true]`. Turning off **Blur age-restricted videos** keeps that field on age-restricted bullets but leaves them unblurred.

### Liked videos and Liked music

Two opt-in toggles under **Playlists → Backed-up playlists → System lists** back up the lists YouTube gives you no export for:

- **Liked Videos** (`LL`) writes `Liked Videos.md` from the thumbs-up list.
- **Liked Music** (`LM`) writes `Liked Music.md` from YouTube Music's liked songs.

Both are off by default. They are read through the same `playlistItems.list` path as any other playlist, so every bullet keeps a real `date` from the day the item was added. Removed entries, Shorts fields, video bullet fields, thumbnails, and channel faces all behave exactly as they do in a playlist note. Their frontmatter type is `lifeline-liked`, which keeps them out of the Dashboard's playlist count, playlists panel, and new-since-sync feed.

The two ids are undocumented, so Google could refuse them without notice. A refusal costs that one list for that run; the other lists still sync, and the existing note stays on disk. Turning a toggle off stops the fetch and leaves the note as a backup. The toggles keep their state in `likedVideosEnabled`/`likedMusicEnabled`; an install that hand-tracked `LL` or `LM` still gets the dedicated note, and touching that system list's row cleans the old entry out of `trackedPlaylists` and `importedPlaylistIds` so the toggle is the only control.

### Removed videos

A video that leaves a playlist upstream stays in `state/playlists.json` as part of the backup. **Playlists → Removed videos in notes** decides what the note does with it:

```markdown
- [title:: [Video Title](https://www.youtube.com/watch?v=abc123)] [channel:: [Blender Guru](https://www.youtube.com/channel/UCxyz)] [date:: 2026-01-05] [removed:: true] [removed_on:: 2026-02-14]
```

- **Keep** (default): the removed video stays in the note as a bullet after the live videos, marked `removed` and, when known, `removed_on`. Every other field stays as it was, the thumbnail is never downloaded again, and any local thumbnail already on disk is deleted. The bullet then carries `thumbnail_url` only, so its picture still draws online.
- **Count only**: the bullet disappears and only `removed_count` reports it, which is how Lifeline behaved before this setting.

Frontmatter records the resolved choice as `removed_mode: keep` or `removed_mode: count`, so a note is self-describing. **Playlists → Removed videos** lists every playlist as its own page. Open one to see the videos it lost, set its **Same as global / Keep / Count only** override, and **Purge** an entry: its bullet leaves the note and the full record moves to `state/purged.json` in the plugin folder. The entry still counts in `video_count` and `removed_count`; **Restore** moves it back so the bullet returns. Changing a mode, purging, or restoring rewrites the affected notes immediately, with no sync, no network, and no quota.

`state/purged.json` is a view-only history of what you deleted, not a second backup. The Removed videos page has a **Clear archive** button. Clearing it, or deleting the file yourself, forgets those entries: they disappear from that page, can no longer be restored, and their contribution to `video_count` and `removed_count` drops on the next rewrite. Keep-mode bullets are unaffected, because archived entries were never drawn. A missing file is treated as an intentional wipe; a corrupt file is copied aside before the archive starts empty.

`removed_on` follows the [journal rule](#journal-links), so it opens that day's note when the note exists. A video removed before this version has no `removed_on` field until it returns and is removed again. Unavailable videos stay count-only in both modes. The dashboard never draws a removed bullet, and the note views hide them by default but can show them with the **Removed** control (see [Views in notes](#views-in-notes)).

### Shorts

**Identify Shorts** (under **Notes**) classifies each playlist and Watch Later video while it syncs and adds two fields to the bullet:

```markdown
- [title:: [Video Title](https://www.youtube.com/watch?v=abc123)] [channel:: [Blender Guru](https://www.youtube.com/channel/UCxyz)] [date:: 2026-01-05] [duration:: 179] [short:: true]
```

- `duration` is the video's length in whole seconds, so Dataview can sort by it as a number. The views format it for reading.
- `short` is written only for a Short. A regular video carries no `short` field, and a video the classifier could not place carries neither `short` nor a guess.

While **Video thumbnails** is set to **Download**, a Short keeps only `thumbnail_url`: its landscape frame is cropped in every layout, so Lifeline never fetches a file for one and deletes any copy an earlier version saved. The picture still draws, from Google. A video the classifier has not placed yet may be downloaded once, then removed on the sync that identifies it.

There are three choices:

- **Confirm with YouTube** (default): a video longer than 3 minutes is a regular video with no request at all. Anything shorter is looked up once on `youtube.com`, where the page itself says whether it is a Short. **This makes one full page request per video under 3 minutes.** It costs no API quota, the answer is cached in `state/playlists.json`, and each video is requested at most once (an unclear page is retried on a later sync). At most 50 pages are fetched per sync, a fraction of a second apart, so a long list of Shorts fills in over several runs. Answers are saved as they arrive, so a sync you interrupt keeps the ones it already checked.
- **Up to 3 minutes**: length only, no request. YouTube-labelled Shorts run up to 3 minutes, so this catches them, but an ordinary video under 3 minutes is mislabelled. Use it when you want a filter without the page requests.
- **Off**: no fields, no requests, and the next sync strips both fields from the bullets.

The first sync that looks a video up raises one notice naming this setting, then never again. Changing the choice needs one sync to add or strip the fields. The fields are written whether or not **Views in notes** is on: the note carries the data, and the view only draws it.

### Video bullet fields

**Video bullet fields** (under **Notes**) adds optional facts to playlist and Watch Later bullets. All three are on by default, so a fresh install records them; turning one off strips its field on the next sync. An existing vault picks up the defaults on upgrade and rewrites its playlist notes once on the next sync:

```markdown
- [title:: [Video Title](https://www.youtube.com/watch?v=abc123)] [channel:: [Blender Guru](https://www.youtube.com/channel/UCxyz)] [date:: 2026-01-05] [published:: 2024-05-03] [blocked:: true]
```

- **Upload date** writes `published`, the video's own upload date (not the date it was added to the playlist). It is plain ISO text and never a journal link, because an upload date is almost always in the past. The views show it beside the channel: next to the channel name on Cinema cards and in Ticket rows, and as a **Published** column in Ledger.
- **Region blocks** writes `blocked` only when the video is blocked effectively everywhere: an allowlist, or a block list covering at least 200 countries. YouTube does not say which country you are in, so a partial block writes nothing rather than a badge that means nothing.
- **Live and upcoming** writes `live` for a running stream and `upcoming` for a premiere. Neither is classified as a Short, and neither carries a duration: a live video has no length yet.

Duration and `short` are deliberately not part of this checklist. They follow **Identify Shorts**, and a second switch over the same fields would silently do nothing.

The note views draw `blocked` as a red **Blocked** badge and `upcoming` as an amber **Upcoming** badge in Cinema, Ticket, and Ledger. The two differ in both colour and label. `live` is not drawn.

### Long notes

**Long-note chunking** (under **Notes**) keeps notes with thousands of bullets responsive. Obsidian renders a Markdown list as one block in a single shot and keeps it in the DOM, so one giant bullet list makes a note slow to open and scroll. Lifeline writes the bullets as independent lists every N items instead, which lets the reading view load and unload the note in blocks.

- The default is 200 items. Enter a whole number from 25 to 1000, or `0` to turn chunking off and keep one list.
- The chunks use alternating Markdown markers (`-`, `*`, `+`) with no blank line or visible separator, so the note still reads as one continuous list. Reading view spacing between chunks is collapsed, and Live Preview is unaffected.
- The change applies on the next sync. Every bullet is still a normal list item, so `file.lists`, the note views, the Dashboard, and Dataview queries are unchanged. With **Views in notes** on, the chunking applies to the companion data note, which is where the bullet list now sits (see [Where the entries live](#where-the-entries-live)).
- Setting it to `0` restores the single-list output on the next sync.

### Journal links

**Journal folder** (under **Notes**, required) controls whether a bullet's date becomes a wikilink:

- A date becomes `[[YYYY-MM-DD]]` only when that day's note exists somewhere under the journal folder, or when the date is today or later.
- Otherwise the date stays plain text. A missing journal folder means every date stays plain.

Dated fields are the playlist `date` and Watch Later `date`, `removed_on` on a removed bullet, plus Channels.md `subscribed_on`. `first_seen` and `last_seen` are sync bookkeeping and never link. The check runs at sync time, so the next sync after a daily note appears updates the links.

## Dashboard note

The dashboard is opt-in. Under **Notes → Dashboard → Dashboard**, choose where it lives:

- **Off**: no dashboard.
- **Note**: `Dashboard.md` at the top of the output folder. It is searchable, linkable, and queryable.
- **Tab**: a workspace tab only. If `Dashboard.md` already exists, it becomes a short pointer note.
- **Both**: the note and the tab.

The dashboard no longer needs the community [Dataview](https://github.com/blacksmithgu/obsidian-dataview) plugin; Lifeline renders it itself. The tab opens from the dashboard ribbon icon or **Lifeline: Open dashboard**, follows the same live updates as the note, and reveals or opens note tabs for internal links instead of replacing the dashboard.

When the mode includes the note, it holds frontmatter (`type`, `last_synced`, `channel_count`, `playlist_count`, `video_count`) and one `lifeline-dashboard` block. There are no headings, because the hero carries the title. Lifeline draws the panels natively from its own sync state, so an open dashboard follows a sync or a settings change without a manual refresh:

- **Header:** a hero with the title, a status badge (**Synced**, **Synced with issues**, **Sync failed**, or **Never synced**), the last sync line with counts, and KPI chips for channels, playlists, videos, and **New since sync**. The first three chips open Channels.md or scroll to the playlists panel.
  - The hero shows the top four channel banners in a mosaic by default. Under **Dashboard → Hero banner**, you can pick one channel instead, and its banner fills the hero. **Banner crop** sets which part of a wide banner stays in view. Click a point on the preview, or focus it and use the arrow keys (Shift for bigger steps, Home to recenter). Both settings apply without a sync.
  - Two panels sit under the hero, side by side: **New since last sync** lists videos added on or after the last sync date, and **Needs attention** lists playlists with unavailable entries, plus removed entries while a playlist is in **Count only** mode. It shows **All clear** when there are none. Removed bullets are never listed or counted as videos. The feed follows **Shorts in views** (under **Views in notes**): Hide Shorts or Only Shorts filters the video rows before the **Feed entries** limit, the **New since sync** chip counts the same filtered list, and every Short row shown carries a small Shorts tag. New playlist rows are never filtered.
- **Playlists:** a **Table / Cards** pill toggle. Cards show the newest playlists with covers. Table lists them alphabetically, with Watch Later pinned first. Both modes stop at **Playlist cards** (default 6). The two liked notes are excluded from this panel, the new-since-sync feed, and the playlist and video counts.
- **Top channels:** the same toggle. Cards show banner, avatar, handle, and counts. Table lists channels by subscribers. Both modes stop at **Top channels** (default 10).

Four toggles under **Notes → Dashboard** turn each panel on or off: **New since last sync card**, **Needs attention card**, **Playlists card**, and **Top channels by subscribers**. The limits are **Feed entries** (default 8, for the new-since-sync list), **Attention entries** (default 6), **Playlist cards** (default 6), and **Top channels** (default 10).

Counts are formatted like YouTube (`109M`, `4.67K`). Hover a number to see the full value.

The dashboard repaints after every sync, and section, limit, hero, and crop changes take effect immediately. In Note or Both mode, rewrite the note with **Create dashboard note**, **Refresh dashboard note**, or the refresh icon on the Dashboard sub-page. In Tab or Both mode, open the tab from the dashboard ribbon icon, **Lifeline: Open dashboard**, or the tab icon on the Dashboard sub-page. The dashboard makes no API calls of its own and writes no script or stylesheet into the vault. In Note and Both mode, its frontmatter stays queryable with Dataview like any other note.

## Views in notes

**Views in notes** is an opt-in toggle, off by default, on the **Notes → Views in notes** sub-page. When it's on, a live view replaces the entry list in Channels.md, in every playlist note, in Watch Later.md, and in the two liked notes, and the entries themselves move into the companion data note beside each note (see [Where the entries live](#where-the-entries-live)). Each note type has its own script in the **Script folder**: `lifeline-channels.js`, `lifeline-playlists.js`, `lifeline-watchlater.js`, `lifeline-liked.js`, and `lifeline-liked-music.js`. Turning the toggle on requires Dataview. Turning it off removes the view blocks from the notes, deletes the scripts, and folds the entries back into the notes.

Each note type has its own layout row on the same sub-page: **Channels layout**, **Playlists layout**, **Watch Later layout**, **Liked videos layout**, and **Liked music layout**. Each offers Poster, Chips, or Table.

- **Poster** (default): cards.
  - Channels.md: *Ambient* cards show the channel banner as a blurred backdrop, with the avatar, name, and count chips over it.
  - Playlist notes, Watch Later.md, and the two liked notes: *Cinema* cards show a 16:9 thumbnail with a labelled **Added** date pill in a corner, the upload date beside the channel name, and the title and channel over a gradient. A play button appears on hover. A video with no thumbnail shows the title's first letter.
- **Chips:** one row per entry.
  - Channels.md: *Split* rows show the avatar and name on the left, and the counts and `subscribed since` date in a tinted pane on the right.
  - Video lists: *Ticket* rows show the thumbnail, a two-line title, the channel and its avatar, the upload date, and the added date on a tear-off stub.
- **Table:** a dense grid.
  - Channels.md: *Cover* rows show a cropped banner with the avatar over it, the handle, counts, and a Tracked column with subscribe, first seen, and last seen dates. The channel ID is shortened to a prefix, and hovering shows the full value.
  - Video lists: *Ledger* rows show thumbnail, title, channel, upload date, and date added.

Layouts are saved per note type. Poster is the default everywhere. An old **Cards** or **Mixed** choice loads as Poster.

Every view has a toolbar:

- **Search** filters entries as you type. The field box beside it sets what it searches: all fields, or a single field such as name, handle, ID, country, or status for channels, and title, channel, added date, or published date for videos. The placeholder names the field. The count sits inside the search box. It shows `10 / 76` and expands to `Showing 10 of 76 channels` on hover.
- **Layout control** (Poster, Chips, Table) switches the view immediately, with no sync. It writes the same per-note-type setting as the Notes dropdowns, so every open view of that type follows it.
- **Shorts control** (All, Videos, Shorts) appears in the video views once the note carries a `short` field. It filters the rows, the search count, and the paging immediately, and writes **Shorts in views** (under **Views in notes**) so the dashboard feed and every open video view follow with no sync. **All** is the default, so nothing is hidden until you choose otherwise. It stays hidden on Channels.md and on a note where **Identify Shorts** has not classified anything yet.
- **Removed control** (All, Live, Removed) appears in the video views once the note carries a `removed` bullet, which a playlist in **Keep** mode writes. **Live** (the default) hides removed videos, **All** shows them beside the live ones, and **Removed** shows only them. It filters the rows, the search count, and the paging immediately, and writes **Removed in views** (under **Views in notes**) so every open video view follows with no sync. It stays hidden on Channels.md, on a note in **Count only** mode, and on a note whose removed entries were all purged.
- **Sort order** (under **Views in notes**) sets the order by date: **Newest first** (default) or **Oldest first**. Entries without a date go last. This setting is read at render time.
- **Refresh entries** (icon only) re-reads the note's bullets, for when you edit them by hand.
- A count such as `Showing 10 of 412 channels`, or `Found 3 of 412 channels` while searching.

Each view paints one page of entries and puts the rest behind a **Show more** button. The page holds 10 entries by default. Change it with **Items per page**, and it takes effect on the next render.

The views read the note's own list entries (`dv.current().file.lists`), so they always match the bullets beneath them. Removed bullets stay in the note as backup; the **Removed** control hides them by default, and a purged entry is never drawn because it is no longer in the note. Dates that are journal links stay clickable in the views: the Cinema pill, Ticket stub, Ledger Added column, Split `subscribed since` date, and Cover rows Tracked dates all open that note.

The stylesheets, one per note type, are regenerated on every sync while the views are on. Each script reads its CSS file when it renders, so a missing file leaves that view unstyled but still working. Hand edits to the CSS are overwritten.

Zero API quota cost. Nothing is fetched when a note opens.

## Images in notes

Two opt-in image settings, under **Images**:

- **Channel avatars and banners** adds `avatar_url` and `banner_url` to each channel bullet, and `avatar` and `banner` once a file is downloaded.
- **Video thumbnails** adds `thumbnail_url` to each playlist and Watch Later bullet, and `thumbnail` once a file is downloaded.

Image fields are inline data in the bullet, not `![[...]]` embeds. The views draw the picture from them. They are written whether or not **Views in notes** is on. Both settings default to **Off**. The channel image fields can each be dropped with the **Avatar** and **Banner** checkboxes under **Channels.md fields**.

A channel you are not subscribed to has no row in Channels.md, so a video bullet carries that channel's `avatar_url` itself, and the view draws it from there. Those channels are never downloaded, even in Download mode: the field stays `avatar_url` only, and any file an earlier version saved for one is removed on the next sync. This is the usual case on `Liked Videos.md` and `Liked Music.md`.

Each setting has three modes:

- **Off** (default): no image fields. The notes are byte-for-byte what Lifeline wrote before this option existed.
- **Link**: the bullet carries the remote URL, for example `[thumbnail_url:: https://i.ytimg.com/vi/abc123/mqdefault.jpg]`. The view loads it from Google's image hosts (`yt3.ggpht.com` for avatars and banners, `i.ytimg.com` for thumbnails) **every time the view renders**. That is one request per render, and it tells those hosts which note you opened.
- **Download**: Lifeline fetches each image **once, during sync**, checks the bytes are really an image (JPEG, PNG, GIF, or WebP), and saves it. The bullet then also carries a local wikilink, for example `[avatar:: [[Blender Guru_UCxyz_avatar.jpg]]]`, `[banner:: [[Blender Guru_UCxyz_banner.jpg]]]`, or `[thumbnail:: [[Some Channel_abc123_Video Title_abc123.jpg]]]`. The view prefers the local file, so nothing is requested when you open a note. Images already on disk are never fetched again. Banners are large, often 100-300 KB each. A removed or unavailable video's downloaded thumbnail is deleted on the next sync, and its bullet keeps only `thumbnail_url`. A Short works the same way while **Identify Shorts** is on: it is never downloaded, and an existing file is removed. A video or channel renamed upstream leaves its old file under the old title; that copy is swept on the next sync, along with any file for a purged entry.

Where Download saves files:

- Channel avatars go to `<Images folder>/avatars/`.
- Channel banners go to `<Images folder>/banners/`.
- Video thumbnails go to `<Images folder>/thumbnails/<playlist name>/`.

**Images folder** appears when either image setting is set to Download. Leave it empty to keep the files under your output folder. The folder must be inside the vault.

A first sync with Download fetches images a few at a time, before it writes the notes. If the connection drops partway, Lifeline stops downloading, logs one warning, and still writes the notes. A failed image keeps its remote `*_url` field as a fallback. It drops to no picture only when there is no URL either, so one bad image affects one bullet.

**Video thumbnails** can also be blurred per video. Under **Images → Blurred thumbnails**, paste video links or IDs separated by spaces, commas, or new lines. Each blurred thumbnail is revealed with a click. The dashboard never reveals them. Age-restricted videos blur by default; **Blur age-restricted videos** turns that off while keeping their `[sensitive:: true]` field, so then only the videos in the list blur.

Image downloads cost no API quota. Thumbnail URLs are built from the video ID. The avatar and banner URLs come from the channel statistics call described under [Quota](#quota).

## Dataview recipes

Query commands run in the order written (`FROM`, then `FLATTEN`, then `WHERE`), so flatten `file.lists` before filtering.

While **Views in notes** is on, the list entries live in the companion data notes (`Channels.data.md`, `Playlists/<name>.data.md`), so queries that read rows should name the output folder or the companion rather than one note. The recipes below work either way: a note with no companion keeps its own lists.

Every video across playlists and Watch Later:

```dataview
TABLE WITHOUT ID v.title AS Video, v.channel AS Channel, v.date AS Added
FROM "95 - Notes/YouTube"
FLATTEN file.lists AS v
WHERE v.title
SORT v.date DESC
```

All subscriptions, with status. The `WHERE` clause uses the ID field, so **Channel ID** must stay on:

```dataview
TABLE WITHOUT ID v.channel AS Channel, v.subscribed_on AS "Subscribed on", v.first_seen AS "First seen", v.status AS Status
FROM "95 - Notes/YouTube"
FLATTEN file.lists AS v
WHERE v.id
```

Biggest channels, by subscribers. This needs the **Subscribers** and **Views** fields on:

```dataview
TABLE WITHOUT ID v.channel AS Channel, v.subscribers AS Subscribers, v.views AS "Total views"
FROM "95 - Notes/YouTube"
FLATTEN file.lists AS v
WHERE v.subscribers
SORT v.subscribers DESC
```

Watch Later only:

```dataview
LIST WITHOUT ID v.title
FROM "95 - Notes/YouTube"
FLATTEN file.lists AS v
WHERE v.title AND (file.name = "Watch Later" OR file.name = "Watch Later.data")
```

Saved playlists only:

```dataview
TABLE file.frontmatter.url AS Link, file.frontmatter.video_count AS Videos
FROM "95 - Notes/YouTube/Playlists"
WHERE saved
```

## Syncing

- **Manual:** command palette → **Lifeline: Sync now**, the ribbon icon (tooltip: **Sync YouTube backup**), or **Sync now** under **Sync** in settings.
- **Automatic:** on Obsidian startup, Lifeline syncs once if the last successful sync is older than **Sync interval (hours)** (default 20). This is **not a background scheduler**, so nothing syncs while Obsidian is closed.
- **Status bar:** shows ✓, ⚠, or ✗ and the time of the last sync. Select it to open the sync log. Hover for a summary of channels, playlists, videos, quota units, and error kinds.
- **Sync log:** the **Open sync log** command and the status bar both open it. It is a read-only view of `sync-log.json`.
- Each run appends an entry, including failed runs.
- A run where one resource fails still syncs everything else. Errors are recorded per resource and shown in the sync log and as a notice.
- A run that goes over **Quota soft limit** still completes. It is marked with a warning.

## Quota

The YouTube Data API allows 10,000 units per day by default. The quota resets at midnight Pacific time. Lifeline counts units for each successful request, and each list call costs 1 unit.

A sync costs roughly:

- **Subscriptions:** 1 unit per 50 subscribed channels.
- **Created playlists:** 1 unit per 50 playlists.
- **Imported playlist IDs:** 1 unit per 50 IDs.
- **Playlist contents:** 1 unit per 50 videos in each tracked playlist (including Watch Later and either liked list). A playlist of 120 videos costs 3 units.
- **Channel statistics:** 1 unit per 50 channels, but only while a Subscribers, Videos, Views, or Country field is on, or a channel image field is on. Avatar and banner URLs ride this same request.
- **Playlist-owner faces:** when a video's channel is not in your Channels.md, Lifeline fetches that channel's avatar in batches of 50, 1 unit each batch, only while **Channel avatars and banners** is on. Those avatars are stored and only the missing ones are fetched.
- **Age ratings:** 1 unit per 50 new videos, only while **Video thumbnails** is on, to detect age-restricted videos.

Image downloads cost no quota.

**Quota soft limit** (default 8000) is a warning threshold, not a hard stop. A run over it completes and reports a warning. Set a lower value to be warned earlier.

## Security & privacy

- **Secrets stay in your system keychain.** The OAuth client ID, client secret, and refresh token are stored through Obsidian's `SecretStorage` (Obsidian 1.11.4 or newer). That uses the OS credential store, such as Windows Credential Manager or macOS Keychain. They are **never** written to `data.json`, the `state/` folder, or any file in your vault. Those files hold only secret names, preferences, and sync state.
- **What leaves your machine:**
  - OAuth calls to `accounts.google.com` and `oauth2.googleapis.com`.
  - YouTube Data API calls to `www.googleapis.com/youtube/v3`, with the `youtube.readonly` scope.
  - Image requests to `yt3.ggpht.com` and `i.ytimg.com`, but only when an image setting is on Link or Download.
- **Images are opt-in and off by default.** With Link, a note view loads each image from Google's image hosts, which reveals the note you opened and your IP address. With Download, the same images are fetched once, during sync. After that, opening a note requests nothing, and the generated scripts never fetch anything themselves.
- **Vault contents stay local.** Lifeline never sends your vault contents, note titles, or file names to Google. It only requests the data and images named above.
- **No telemetry, no third-party services, no remote code.** Scripts and stylesheets are generated locally.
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
npm run deploy   # build, then copy artifacts into <GITHUB_DIR>/Obsidian/Zettelkasten/.obsidian/plugins/lifeline (GITHUB_DIR is your GitHub root)
```

Source layout:

- `src/main.ts`: plugin lifecycle, commands, ribbon, status bar, and persistence.
- `src/auth.ts`: OAuth loopback flow and keychain secrets.
- `src/youtubeApi.ts`: quota-aware YouTube Data API client.
- `src/sync.ts`: sync orchestration, state diffing, vault writes, and image downloads.
- `src/syncLog.ts`: the sync log.
- `src/markdown.ts`: note renderers, image fields, journal links, and output paths.
- `src/blurredThumbnails.ts`: parsing for the blurred-thumbnail list.
- `src/dashboard.ts` and `src/dashboard/`: the native Dashboard.md note, its model, renderer, and block.
- `src/dashboardScript.ts`: scripts-folder helpers still shared by the DataviewJS note views.
- `src/noteViewsScript.ts`: the five note-view scripts and their stylesheets.
- `src/systemPlaylists.ts`: the LL/LM system-list table shared by routing, fetching, and settings.
- `src/collector.ts`, `src/playlistIds.ts`, `src/webviewCompat.ts`: saved-playlist collection.
- `src/json.ts`: type-safe JSON helpers.
- `src/ui/syncLogModal.ts`: the sync-log viewer.
- `src/settings/`: the settings tab. `index.ts` declares the five groups. Each group and sub-page is in its own file (`notes.ts`, `viewsPage.ts`, `dashboardPage.ts`, `images.ts`, `account.ts`, `playlists.ts`, `collectPage.ts`, `syncSection.ts`, and others). `types.ts` holds the settings shape, and `ui.ts` the shared builders.

Sync state persists in the `state/` folder, and settings persist in `data.json`. Both live in the plugin folder, next to `sync-log.json`. None of them holds secrets. Existing installs are migrated from the old single `state.json` and `state_purged.json` files on first launch, which are then renamed to `state.json.migrated-<timestamp>` and `state_purged.json.migrated-<timestamp>`. If `state/runtime.json` exists but `state/playlists.json` is missing, sync pauses instead of replacing the backup with an empty one: restore the file, or delete `state/runtime.json` and reload Obsidian to start a new backup. A corrupt state file is copied to `<name>.corrupt-<timestamp>` before Lifeline continues with defaults.

Progress is tracked in [GitHub issues](https://github.com/Aaqil101/obsidian-lifeline/issues).

For a faster dev loop, point the [Hot-Reload](https://github.com/pjeby/hot-reload) community plugin at the plugin folder while `npm run dev` runs.

## License

Copyright (C) 2026 Aaqil101.

Lifeline is free software licensed under the [GNU General Public License v3.0 or later](LICENSE).
