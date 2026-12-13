# Obsidian community plugin

## Project overview

- Target: Obsidian Community Plugin (TypeScript → bundled JavaScript).
- Entry point: `src/main.ts` compiled to `main.js` and loaded by Obsidian.
- Required release artifacts: `main.js`, `manifest.json`, and optional `styles.css`.

## What this plugin is (Lifeline)

- Backs up YouTube subscriptions, playlists, and a watch-later substitute into Markdown notes (output folder has no default; sync stops until one is set): `Channels.md`, `Playlists/<name>.md`, `Watch Later.md`, the opt-in `Liked Videos.md` and `Liked Music.md` system-list notes, an opt-in `Dashboard.md` home note (one native `lifeline-dashboard` block rendered by the plugin from sync state, with no Dataview dependency, plus an optional persistent `lifeline-dashboard-view` workspace tab opened from a ribbon icon or the **Open dashboard** command), opt-in per-note views above the bullets (one native `lifeline-*` fence per note: `lifeline-channels`, `lifeline-playlists`, `lifeline-watchlater`, `lifeline-liked`, and `lifeline-liked-music`, in one of three layouts each, picked per note type in settings or in the note's own toolbar), and opt-in avatar/thumbnail image fields at the end of the bullets themselves (`avatar_url`/`avatar`, `thumbnail_url`/`thumbnail`, channel `banner_url`/`banner`, drawn by the views; `off` / `link` / `download`; a video bullet carries `avatar_url`/`avatar` as well, but only while its channel has no row in Channels.md to join a face from). The sync log (`sync-log.json`) lives in the plugin folder.
- Desktop-only (`isDesktopOnly: true`, `minAppVersion: 1.14.0` for the declarative settings API; 1.14 is also the tested floor). No mobile, no telemetry, no video downloads.

### Architecture (keep `main.ts` lifecycle-only)

- `src/main.ts`: lifecycle, commands, ribbon, status bar, `sync-log.json` persistence, the `state/` folder facade (`stateStore` load/save delegates, the `stateLoadError` that pauses sync when the backup is incomplete, and the one-time `data.json` key upgrades (`noteTables` -> `noteViews`, `noteLayout` -> `noteLayouts` via `expandLegacyLayout()`, and `noteLayouts` itself via `normalizeStoredLayouts()`, which rewrites the retired `cards` and any unknown value to poster; `removedVideosMode` and `removedVideoOverrides` are normalized on load too, so an unknown mode falls back to keep and an override that is not keep/count is dropped; `noteChunkSize` is clamped to its range, with 0 meaning off; `syncIntervalHours` is converted into `syncIntervalMinutes` (default 360) and the stale key dropped; each fills or purges the stale key and saves once only when something actually changed, so an ordinary startup stays read-only), the `runLegacyMigration()` call after the state load and before the commands register, the `registerAutoSync()` call (the 15 second launch attempt and the due-time timer owned by `src/autoSync.ts`), the `lifeline-dashboard` code-block processor, the dashboard workspace view registration with its ribbon icon and **Open dashboard** command, the debounced `notifyViewsChanged()` repaint signal, the `createDashboard()` write-and-open helper, and the `registerNoteChunkStyle()` reading-view post-processor that tags the chunked bullet blocks.
- `src/autoSync.ts`: the automatic sync loop. A 15 second launch attempt plus a self-arming timer that sleeps at most a minute but lands exactly on the due time when it is closer (so a 10 minute interval does not drift to the next poll); each attempt requires a connected account, no `stateLoadError`, an online browser (`window.navigator.onLine`), no in-flight run (via `isSyncInFlight()`), no active backoff, and `state.lastSuccessAt` older than `syncIntervalMinutes`. A failed automatic run backs off 15 minutes, doubling to a 2 hour cap; any later success clears it (manual runs count, because both update `lastSuccessAt`), and the penalty is in-memory so a reload starts at the normal interval. A rejected run is logged and treated as a failure so the timer chain survives. Automatic runs call `syncNow({ quietSuccess: true })`, so an all-good run posts no Notice while warnings and failures still do. The plugin's timer stops when Obsidian closes; a closed vault is the standalone runner's job.
- `src/migration.ts`: the one-time upgrade from the DataviewJS note views. `runLegacyMigration()` sweeps the retired generated scripts and stylesheets from the old Script and Styles folders, drops those keys from `data.json` once the sweep is clean, rewrites `Dashboard.md` and, while Views in notes is on, `Channels.md` plus every tracked playlist, Watch Later, and enabled liked note from current state with no API calls or quota, and sets `settings.formatVersion` so the rewrite runs once. The sweep retries on later launches while its keys remain. It refuses the note rewrite when the backup is incomplete, the output folder is unset, or there is no sync state.
- `src/stateStore.ts`: the `state/` folder persistence: paths, one file per concern (`channels.json`, `playlists.json`, `faces.json`, `runtime.json`, `purged.json`), safe reads that copy a corrupt file to `<name>.corrupt-<timestamp>` before defaults are used, per-group saves (`savePlaylists()` for the Shorts checkpoint, `saveAll()` at the end of a run), the one-time migration from the old `state.json`/`state_purged.json` (runtime written last as the commit marker, legacy files renamed to `.migrated-<timestamp>`), and the missing-backup guard: when `state/runtime.json` exists but `state/playlists.json` is gone, sync pauses instead of overwriting the archive with an empty one.
- `src/syncLock.ts`: the cross-process `state/sync.lock` shared by the plugin and the standalone runner. Holds `{ pid, startedAt, owner }`; stale when older than two hours, when the pid is known dead, or when it is our own pid. A corrupt lock reads as absent. `waitForSyncLock()` claims it or waits for a live holder, and release removes it only when the claim is still ours. The claim is best effort because `DataAdapter` has no exclusive-create primitive, but the post-write re-read makes a simultaneous claim lose. `clearPluginSyncLock()` runs at plugin startup: a plugin claim found in a fresh `onload` is a leftover (Obsidian cannot open one vault twice), so it is removed before the auto-sync timer can wait on it.
- `src/auth.ts`: Google OAuth 2.0 installed-app flow with a loopback HTTP listener on `127.0.0.1`. Client ID, client secret, and refresh token live in `app.secretStorage` (OS keychain); **never** in `data.json`/`state/`, which store only the secret *names*. The loopback server, secret storage, and token cache stay here; the token requests come from `src/oauth.ts`.
- `src/oauth.ts`: the Google token requests shared by the plugin and the runner: `buildAuthUrl()`, the authorization-code exchange, and the refresh-token exchange, including the `SyncError` messages and refresh-token rotation. The caller owns the loopback listener, storage, and caching, because those differ between the keychain and DPAPI.
- `src/dpapi.ts`: the Windows DPAPI helper used by `headless/credentials.ts`. Encrypts and decrypts through PowerShell 5.1 with the plaintext on standard input, and narrows `PSModulePath` so a PowerShell 7 parent cannot break module loading.
- `src/youtubeApi.ts`: YouTube Data API v3 client: pagination, quota accounting, 401→refresh+retry once, exponential backoff on 403/429/5xx, batched channel statistics and by-ID playlist metadata (50 ids per quota unit; the latter titles imported saved-playlist IDs, which `mine=true` never lists) + `listChannelFaces()`, the snippet-only batched lookup for channels that are playlist owners rather than subscriptions, `listVideoMetadata()`, the videos.list pass (snippet + contentDetails) that returns each video's age flag, duration (parsed by `shorts.ts`), region block (`GLOBAL_BLOCK_MIN_COUNTRIES` = 200, or any allowlist), and live/upcoming state, and `isPlaceholderTitle()`/`listLiveVideos()`, the dead-entry check: the first recognizes YouTube's `Deleted video`/`Private video` placeholder, the second resolves the ids of a playlist row that newly looks dead (videos.list, snippet only, 1 unit per 50) so a false placeholder can be vetoed before sync acts on it.
- `src/shorts.ts`: Shorts detection. `parseIsoDuration()` turns `contentDetails.duration` into whole seconds (`P0D` → null, so a live or upcoming video stays unclassified), `withinShortsCeiling()` is the single 180-second ceiling rule the duration-only choice uses as its answer and Confirm uses only to skip a request, and `classifyWatchPage()`/`probeShorts()` read the watch page's `og:url` (falling back to `canonical`): `/shorts/` is a Short, `/watch?v=` a regular video, anything else unknown and retried. `SHORTS_MAX_SECONDS` (180) is a ceiling, never an answer: it only lets a long video skip its request. `SHORTS_PROBE_LIMIT` (50) caps the page requests per run, `probeGapMs()` returns the randomized 150-400 ms pause sync takes between them, and `VIDEO_META_VERSION` is the `metaVersion` sentinel that makes an upgraded `state/playlists.json` refill exactly once (later field additions bump it rather than adding a second migration).
- `src/systemPlaylists.ts`: the single table for the opt-in system lists (`LL` -> `Liked Videos.md` / view kind `liked` / `likedVideosEnabled`, and `LM` -> `Liked Music.md` / `likedmusic` / `likedMusicEnabled`), plus `enabledSystemPlaylistIds()`, `systemPlaylistForId()`, `isSystemPlaylistId()`, `systemPlaylistPath()`, `systemPlaylistViewKind()`, and `systemPlaylistTitle()` (a resolved title, falling back to the fixed "Liked Videos"/"Liked Music" rather than echoing the raw id). Routing, fetching, and the settings rows read this one list. It never writes to `trackedPlaylists` or `importedPlaylistIds`.
- `src/sync.ts`: orchestration: `runSync(plugin, options?)` takes `SyncRunOptions` (`quietSuccess` keeps an all-good automatic run silent while warnings and failures still post their Notice; `lockOwner` and `lockWaitMs` let the runner claim `state/sync.lock` as `runner` with a shorter wait), claims that lock through `src/syncLock.ts` before `doSync()` and releases it in `finally` (a live holder is waited for, up to 5 minutes by default; on timeout the run returns a lock error and writes no sync-log entry, no state, and no `lastSuccessAt`), `isSyncInFlight()` lets the poll defer to a running run, per-resource error isolation (auth/quota/network/api/io; one failure never aborts the run), state diffing (a video that disappears is flagged `removed` and gets `removedOn` stamped only on the transition; a returning video clears both and prunes any archive copy; `dropFalsePlaceholders()` confirms a playlist row that newly arrives as a `Deleted video`/`Private video` placeholder against `videos.list` before it is believed, so a video that still resolves keeps its bullet, its downloaded thumbnail, and its title, while a genuinely dead id stays unavailable and a failed lookup leaves the placeholder standing; an existing record never takes a placeholder as its title), vault writes (including the opt-in `Dashboard.md` native block when the dashboard mode includes the note, or the pointer/disabled note otherwise, plus the native `lifeline-*` fences baked into Channels/playlist/Watch Later/liked notes; the two system-list ids are added to the run's working tracked/imported sets only while their toggle is on, and are routed by id to their own root notes even on an install that hand-tracked them, deleting any stale `Playlists/<fileName>.md`; `writeGeneratedNote()` writes every generated note through `splitNoteBullets()`: with a view block the bullet block lands in the companion `Name.data.md` (`type: lifeline-data`) and the note keeps its frontmatter, H1 and view, while a note without one keeps every bullet and a stale companion is trashed, so Views in notes off restores the single-file layout; `removeNoteViews()` folds a companion back through `noteBullets()` and trashes it, so switching the views off never leaves an empty note), and the offline rewrite path (`rewritePlaylistNotes()` re-renders tracked playlist, Watch Later, and opted-in liked notes with no network, no quota, and no sync log, using `state.lastSync` for `last_synced` and disk-only image names; `purgeRemovedVideo()` moves an entry into `state/purged.json` so only the bullet disappears while its frontmatter counts stay, `restoreRemovedVideo()` moves it back, `clearPurgedArchive()` wipes the archive and drops its counts, and all three rewrite the note; `waitForSync()`/`waitForArchiveOperation()` serialize them against a running sync), the channel faces for playlist owners that Channels.md has no row for (`collectChannelFaces()` prunes `state.faces` to those channels on every run and fetches only the gaps through the snippet-only `listChannelFaces()`; subscribing to one prunes it back out, so the fields vanish on the next rewrite and the view joins from Channels.md instead; those channels are never downloaded, so their bullet keeps `avatar_url` only and `collectChannelImages()` deletes a copy an earlier build saved), the Shorts pass (`refreshVideoMetadata()` fills age, duration, region block, and live/upcoming once per `metaVersion`; `classifyShorts()` answers long videos from the duration ceiling and probes the rest under `SHORTS_PROBE_LIMIT`, one at a time with a randomized gap, writing each answer onto every record of that video and checkpointing `state/playlists.json` every 25 probes so an interrupted run keeps the work it paid for, leaving an unclear page unclassified so a later run retries, and `announceShortsProbes()` raises the one-time disclosure Notice keyed off `shortsNoticeShown`), the opt-in thumbnail downloads, run in batches just before the note that shows them (channel images first, then one batch per playlist into `thumbnails/<playlist>/`, with a pause between batches; bounded concurrency, abort timeout, magic-byte validation, one aggregated error per run; an earlier build's root copies are adopted, not re-fetched, and a removed or unavailable entry's downloaded copy in that playlist's folder is deleted so its bullet falls back to `thumbnail_url`, except that an entry that only became unavailable in the current run keeps its file until the next run (the `previousUnavailable` snapshot, so a wrong placeholder costs no image while a real deletion is still swept one run later), and a Short's is skipped and deleted the same way while Identify Shorts is on; any other file in a playlist's folder, such as an old title after an upstream rename or a purged entry, is swept too), append-only sync log in the plugin folder (the run also records `shortsProbed`, mirroring `imagesDownloaded`).
- `src/markdown.ts`: pure Markdown renderers (Dataview inline-field entries, per-field channel rendering, optional `viewBlock` param for the opt-in native view, optional trailing image fields (`avatar_url`/`avatar`, `thumbnail_url`/`thumbnail`, channel `banner_url`/`banner`, each gated on its own `channelsFields` toggle, plus the channel face a video bullet carries itself through `BulletImages.faces` when the channel has no Channels.md row, as `avatar_url` only, since an unsubscribed channel is never downloaded); the two image kinds are shaped as the shared `ImageFields`, so one `bulletImageFields()` call writes either, and `renderPlaylistNote(..., options)` takes a `PlaylistNoteOptions` object whose `shorts` gate writes `[duration:: N]` and `[short:: true]` after the date, before the image fields, and stops a Short naming its downloaded `thumbnail`, and whose `fields` gate (the `videoFields` checklist, all on by default) writes `[published:: YYYY-MM-DD]` as plain ISO text (never a journal link), `[blocked:: true]` only for an effectively global block, and `[live:: true]`/`[upcoming:: true]` from `liveBroadcastContent`, and whose `removedMode` option (`keep`/`count`, count when omitted) appends removed videos (never unavailable ones) after the live ones in Keep mode with `[removed:: true]` and `[removed_on:: ...]` plus a `removed_mode` frontmatter line, and writes only `thumbnail_url` for a removed video, never the local `thumbnail` field, while `archivedCount` adds the purged entries parked in `state/purged.json` to `video_count` and `removed_count` without drawing them, and whose `noteType` option writes `type: lifeline-playlist` by default or `type: lifeline-liked` for the two system-list notes, so the Dashboard's playlist type guard skips them, and whose optional `chunkSize` splits the bullet list every N items by alternating the `-`, `*`, and `+` markers with no blank line or visible separator, so Obsidian can render a long note in blocks instead of one giant list) + output path/file-name helpers (`outputPaths()` with the `likedVideos` and `likedMusic` root notes, `imagesParentFolder()`, `normalizeFolder()`, resolving the configurable images parent down to its `thumbnails/` sub-folder, with `''` and `/` both meaning the vault root); the dated bullets (`date` on playlist and Watch Later entries, `subscribed_on` on Channels) carry `journalDate()`, a pure helper that wikilinks `[[YYYY-MM-DD]]` only when the day's note exists in the configurable `journalFolder` (no default; blank stops the sync until a folder is chosen; a folder missing from the vault, or notes that are not inside it, print dates plain; the date is today or later always links; `first_seen`/`last_seen` are sync bookkeeping and never link), with sync.ts building the journal-name set once per run + the companion data-note helpers: `dataNotePath()` (`Name.md` becomes `Name.data.md`, beside it), `splitNoteBullets()` (splits a rendered note at its first bullet line, so the note a user opens keeps frontmatter, H1 and the view block while the exact bullet block moves to the companion), `noteBullets()` (the same block read back out, for folding it in when the views go off), and `renderPlaylistDataNote()`/`renderChannelsDataNote()` (`type: lifeline-data`, `playlist_id`/`title`/`last_synced` where they apply, then the bullets). A note with no view block is never split, so views-off output stays byte-identical.
- `src/dashboard.ts`: `Dashboard.md` renderer (pure: frontmatter counts, including `archivedVideoCount` from state/purged.json, + one empty `lifeline-dashboard` fence; the native block draws the hero and every panel, so no H1 or section headings are written). Both dashboard call sites filter the enabled system-list ids out of the tracked set before counting, so `Liked Videos.md`/`Liked Music.md` never enter `playlist_count`, `video_count`, the native panels, or the archived total.
- `src/dashboard/`: the native dashboard. `mode.ts` is the shared `DashboardMode` (`off`/`note`/`tab`), its options, defaults, normalization, and the note/tab predicates; `apply.ts` is the one mode transition routine (write or replace the note, show or hide the ribbon, close open tabs when the tab is not selected, emit the change signal). `model.ts` is pure (`state` + `purgedState` + settings -> hero rows, playlist rows, channel rows, feed, attention, counts, image refs); `build.ts` turns the live plugin into that model for both hosts; `render.ts` builds the Glass cockpit DOM (banner hero carrying the status badge, sync line and KPI chips, the new-since-sync and pulsing needs-attention panels side by side, and the playlists and channels panels each with a pill **Table / Cards** toggle, cards as the default: playlist covers from the newest thumbnail and channel cards with banner, avatar, handle and counts, tables drawing all playlists and the top channels transparently); `block.ts` is the `MarkdownRenderChild` registered for the fence; `view.ts` is the optional `lifeline-dashboard-view` `ItemView`, registered with a `layout-dashboard` ribbon icon and an **Open dashboard** `checkCallback` command, and `open.ts` reveals an existing view leaf or opens a new tab. Both hosts subscribe to `lifeline:views-changed` and preserve their own Table/Cards state. `open.ts` also provides `revealOrOpen()`, used by the renderer for every internal link, so a playlist or note link reveals an existing note tab or opens a new one instead of replacing the dashboard. The hero draws the picked channel's banner full-bleed when `settings.dashboardHeroChannel` resolves to a channel with a banner, and the top-4 mosaic otherwise; the picked banner is cropped to `settings.dashboardHeroFocus`, while the mosaic keeps the centered default. The feed follows `settings.shortsFilter` live, filters before the feed limit, keeps new-playlist rows unfiltered, tags each Short row, and counts the same list in the **New since sync** chip. A removed bullet is never drawn; `removed_count` joins the hidden total only when the resolved mode is `count`, so Keep-mode entries are never double-counted.
- `src/views/events.ts`: the shared `VIEWS_CHANGED` event name. Native blocks subscribe; `main.ts` emits a debounced signal after a sync, after view-affecting settings saves, and after purge/restore/clear.
- `src/views/`: the native note views. `kind.ts` holds the five kinds (`channels`, `playlists`, `watchlater`, `liked`, `likedmusic`), their `lifeline-*` fence languages (`NOTE_VIEW_FENCES`), `noteViewBlock()` (the empty fence a note bakes), the channels/playlist section split, the row nouns, and the paging bounds (`DEFAULT_VIEW_PAGE_SIZE` 10, 1-1000, `normalizeViewPageSize()`); `parse.ts` reads the bullets (`parseBullets()`/`parseNote()`) with the same bracketed inline fields Dataview indexes, keeping links, wiki links, dates, and image values as written and coercing `true`/`false`/integers, plus the trailing `text` (legacy embeds still read); `model.ts` turns a parsed page into sortable `Entry` rows (`buildEntries()` filters channels by `channel` without `title` and videos by `title`), with `parseLink()`/`parseDate()`/`dateText()` (journal wiki links keep their target), `imageValue()`/`itemImage()`/`itemThumbnail()`/`itemBanner()` (local first, remote fallback, legacy embeds), `fmtShort()` (`4.67K`, `109M`), cached lowercased search scopes, and `orderEntries()` (dated rows by their key, undated last); `render.ts` draws the same three layouts and toolbar as the retired scripts: Poster (Ambient channel cards, Cinema video cards), Chips (Split rows, Ticket rows), and Table (Cover rows, Ledger), the debounced search with its inside count (`10 / 76`, expanding to `Showing 10 of 76 channels`), the field-scope select, the Poster/Chips/Table segmented control, the video **Shorts** (`All`/`Videos`/`Shorts`) and **Removed** (`All`/`Live`/`Removed`) controls, an icon-only Refresh, and one page of rows behind **Show more** (live `viewPageSize`); every layout reads the image fields off the bullet, joins a video's channel avatar from Channels.md by URL or lowercased name (falling back to the bullet's own `avatar_url` and then a tinted letter), draws `blocked`/`upcoming` badges and the upload date, keeps journal dates as real internal links, and blurs a `sensitive` image when `blurAgeRestricted` is on or the id is in `blurredThumbnailVideos`; layout and filter changes write the shared settings through `saveSettings()`, whose signal repaints every open view, so no sync is needed; `block.ts` is the `MarkdownRenderChild` per fence: it reads the visible note or its `.data.md` companion, joins Channels.md or its companion for video kinds, and repaints on `VIEWS_CHANGED`, on the note/companion `modify`, and on `metadataCache` changes, with a 200 ms debounce; the Refresh button re-reads on demand. No generated script, no stylesheet file, and no Dataview dependency: the CSS lives in the plugin's `styles.css` under `.lifeline-views`.
- `src/noteChunkStyle.ts`: the reading-view post-processor that tags the independent list blocks long-note chunking writes (only in notes whose frontmatter `type` is `lifeline-channels`, `lifeline-playlist`, `lifeline-liked`, or `lifeline-data`, the companion the bullets live in). `styles.css` then collapses their block margins so a chunked note still reads as one continuous list; the note file is untouched, and Live Preview needs no rule because the chunks carry no blank line.
- `src/collector.ts`: shared saved-playlist collector script source (Mode 1 console paste + Mode 2 `executeJavaScript` in the user's Web viewer tab); DOM-only reads.
- `src/playlistIds.ts`: lenient saved-ID parsing (JSON array / one-per-line / mixed), shape warnings (keep odd IDs), and the `importedPlaylistIds` set helpers for `data.json`.
- `src/purgedState.ts`: the `state/purged.json` archive: `PurgedPlaylist`/`PurgedState`, `purgeVideoToArchive()`/`restoreVideoFromArchive()`, `pruneReturnedVideos()` (drop an archive copy when the video is active again), `migratePurgedFlags()` (move the older `purged: true` records out of the live playlists once), `archivedCount()`/`archivedTotal()` (the entries still counted in a note), `archivedEntries()`, and `clearArchive()`. The archive is a disposable, user-facing history: clearing it drops those counts on the next rewrite.
- `src/webviewCompat.ts`: **Web viewer** core-plugin helpers: enable check, open a URL in a new tab (never enabling the core plugin ourselves), and finder for an open tab to collect from; structural, feature-detected access to Obsidian's internal-plugin registry (no `any`).
- `src/ui/syncLogModal.ts`: read-only modal viewer for `sync-log.json` (the plugin folder isn't vault-indexed, so the log can't open as a note).
- `src/settings/`: the settings tab, split one file per concern so no file carries the whole tab. The tab is **declarative** (`getSettingDefinitions()`, Obsidian 1.13+): Obsidian renders the landing page from the definition tree and indexes every definition's `name`/`desc` for built-in settings search. There is no `display()`, no manual sub-page router, and no back crumb: a sub-page is a `page` definition whose factory wraps the page module's renderer, so the way back is native.
    - `index.ts`: `LifelineSettingTab` implementing `getSettingDefinitions()` (the six landing groups in order: Google account, Notes, Images, Playlists, Sync, Support) and `refresh()` (delegates to `update()`; rows whose change alters what else is shown call it). `display()` is deliberately absent: a non-empty definitions array means the app never calls it. Re-exports `LifelineSettings`/`DEFAULT_SETTINGS`/`NoteLayout`/`NoteLayouts`/`DEFAULT_NOTE_LAYOUTS`/`expandLegacyLayout`/`normalizeStoredLayouts`/`normalizeRemovedMode`/`normalizeRemovedOverrides`/`normalizeSyncIntervalMinutes`, so `from './settings'` still resolves and `playlistIds.ts` is unchanged.
    - `types.ts`: `LifelineSettings`, defaults, and the `FIELD_ROWS`/`VIDEO_FIELD_ROWS`/`DASHBOARD_ROWS` checklists (`ChannelsFieldSettings` now also has `avatar`/`banner`, default on; `videoFields` is the separate playlist/Watch Later checklist (`published`, `blocked`, `live`, all on by default because the facts are unrecoverable once a video is deleted), and duration/`short` are deliberately absent from it because Identify Shorts owns them; `dashboardMode` is `off`/`note`/`tab`, migrated from the old `dashboardNote` boolean as note or off; the retired `both` value maps to note; `dashboardHeroChannel` is the picked hero-banner channel URL, `''` = the default mosaic; `dashboardHeroFocus` is the `HeroFocusPoint` crop center for that banner, percent of the image each way, default the middle; `normalizeHeroFocus()` clamps a hand-edited value back to 0-100 per axis) + the layout types: `NoteLayout` (`table`/`chips`/`poster`; `cards` is gone too, the poster card having replaced it), `NOTE_LAYOUT_OPTIONS` (the three dropdown choices, Poster first), `NoteLayouts` (`Record<NoteViewKind, NoteLayout>`, one per note type), `DEFAULT_NOTE_LAYOUTS` (poster for all five, so an upgrade changes nothing), `LAYOUT_ROWS` (the five settings rows, including **Liked videos layout** and **Liked music layout**), `expandLegacyLayout()` (the pure `noteLayout` -> `noteLayouts` migration, landing `cards`, `mixed`, and anything unrecognized on the defaults and returning null when there is no legacy key so an ordinary load never writes), and `normalizeStoredLayouts()` (the load-time fixer: `cards` becomes poster, a missing or unknown per-kind value becomes that kind's default, and it returns null when the stored object was already valid, so startup only writes when something changed). Also here: the Shorts defaults and option lists (`shortsDetection` `confirm`/`duration180`/`off`, default `confirm`; `shortsFilter` `all`/`hide`/`only`, default `all`, read live) and the **Removed in views** filter (`removedFilter` `all`/`hide`/`only`, default `hide`, read live by the four video views; `hide` preserves the views' pre-filter behaviour); the internal `shortsNoticeShown` flag that makes the first-run probe Notice happen once; the Removed-video settings (`removedVideosMode` `keep`/`count`, default `keep`; `removedVideoOverrides` keyed by playlist id, empty by default, with `resolveRemovedMode()` giving the per-note answer, `REMOVED_MODE_OPTIONS`/`REMOVED_OVERRIDE_OPTIONS` the dropdowns, and `normalizeRemovedMode()`/`normalizeRemovedOverrides()` the load-time fixer); the two system-list settings (`likedVideosEnabled` and `likedMusicEnabled`, both false by default, read by `systemPlaylists.ts` and never written into the tracked/imported arrays); the long-note chunking setting (`noteChunkSize`, default 200, 0 = off, with `DEFAULT_NOTE_CHUNK_SIZE`/`MIN_NOTE_CHUNK_SIZE`/`MAX_NOTE_CHUNK_SIZE` and `normalizeNoteChunkSize()` in `markdown.ts`); the automatic-sync interval (`syncIntervalMinutes`, default `DEFAULT_SYNC_INTERVAL_MINUTES` 360, with `normalizeSyncIntervalMinutes()` clamping a hand-edited value to whole minutes of at least 10); the union types live in `src/types.ts`.
    - `ui.ts`: `group()`/`pageIntro()`/`renderRow()`/`pageDefinition()`/`noteParagraph()`/`authErrorMessage()` as free functions over a `SettingsHost` interface (`{ plugin, refresh() }`), so page modules `import type` it instead of the tab class and no cycle forms. `group(containerEl, name?, note?, decorateHeading?)` draws a sub-page card (`setting-group lifeline-settings-card`): a note under a named group becomes the heading description, a note without a name becomes an inset paragraph, and the optional decorator adds heading icons. `pageIntro(containerEl, text)` writes the bordered intro header at the top of a sub-page. `HostedPage.display()` adds `lifeline-settings-page`, the centered shell the stylesheet targets. `renderRow(name, desc, draw, visible?)` is the one row helper the landing groups are built from: it returns a `render` **definition** carrying the searchable `name`/`desc`, while `draw` only adds controls to the `Setting` the framework hands it. Rows are deliberately `render` definitions rather than native `control` ones because several carry behaviour a plain control cannot express (a folder value that only commits on blur, a menu dropdown that writes a live view setting). `menuDropdown(setting, options, value, onChange)` is the shared settings dropdown: it appends a small button to the setting's control element and opens an Obsidian `Menu` with a checkmark on the current value, so every settings choice uses the theme popup instead of a native select. `pageDefinition(host, name, desc, render)` returns a `page` definition whose factory wraps an imperative page renderer in a `HostedPage extends SettingPage`, so the sub-page gets native titlebar/back navigation and a page-scoped host whose `refresh()` re-runs that page's own `display()`.
    - `folderPicker.ts`: `folderSetting(row, options)` adds its controls to a `Setting` the caller already owns (the row's `name`/`desc` come from that caller's definition, so the options carry neither): a text input with `AbstractInputSuggest<TFolder>` typeahead plus an extra button opening `FuzzySuggestModal<TFolder>`; they commit only on blur, Enter, or a browse pick, never per keystroke, so a concurrent sync never reads a half-typed path. Used by output folder, **Journal folder**, and **Images folder**.
    - `channelPicker.ts`: `heroChannelSetting()` row, the channel-shaped sibling of `folderSetting()` over the live `state/channels.json` list: typeahead plus a `FuzzySuggestModal` browse button plus a clear button, same commit-on-blur/Enter/pick rule. The box holds the channel title (raw URL when the stored one is stale, so it stays visible and clearable) while the setting holds the channel URL, the identity Channels.md always writes; a typeahead pick commits its URL directly so two channels sharing a title cannot swap each other, a title or handle typed by hand resolves on blur, an unknown http(s) URL is kept as-is (the hero falls back until it syncs), and anything else reverts instead of storing. It only saves; the page decides what a change implies. Exports `normUrl()`, the shared trim-and-trailing-slash URL comparison, and takes an `onPick` hook so a row below it (the crop preview) can follow a new pick without the page re-rendering.
    - `heroFocus.ts`: `heroFocusSetting()` row, the **Banner crop** preview under the hero pick: the picked banner at the hero's shape, click (or arrow-key, Shift for larger steps, Home to recenter) to store which part of the wide banner survives the hero's `object-fit: cover` crop, as a `dashboardHeroFocus` percent point. The preview resolves the image the way the native block will (downloaded thumbnail if on disk, else the remote `banner` URL) via `heroBannerSource()`, shows a hint instead when no channel with a banner is picked, and commits once per gesture (release/keyup, not per pixel). Returns a setter the page uses to repoint the preview when the pick above changes.
    - `account.ts`: the Google account group (`accountGroup()` returns the definition group: a colour-coded connection row with the CTA, plus a Credentials page door) + Credentials sub-page (two SecretComponents + Security link). The connection row's name and desc are computed from the live connection state, and the auth button's finally-block calls `host.refresh()` so the row repaints as Connected.
    - `notes.ts`: the Notes group (`notesGroup()` returns the definition group: output folder, **Journal folder** that dated bullets wikilink into under the exists-or-today-or-later rule, **Identify Shorts**, a **Long-note chunking** number row (splits every generated bullet list every N items, 0 = off, committed on blur or Enter, applied on the next sync), the **Video bullet fields** page door (its sub-page holds the three `published`/`blocked`/`live` toggles, all on with a reset; duration/`short` are absent on purpose), the **Views in notes** page door, and the **Channels.md fields** and **Dashboard** page doors) + Channels.md fields sub-page with reset. The five layout rows come from `LAYOUT_ROWS` (one per note type, each naming the note it drives) and offer Poster/Chips/Table from `NOTE_LAYOUT_OPTIONS_BY_KIND`: they sit directly under the toggle they belong to, stay live while the toggle is off but are described as inactive there, and need no rewrite on change because each view reads its own slot out of `settings.noteLayouts` at render time. A layout changed in a note's toolbar lands in the same slot, so the two are one setting, not two. It also carries the **Identify Shorts** row (default Confirm with YouTube; the description is the disclosure for the page requests that default makes, and changing it needs one sync to add or strip the fields).
    - `images.ts`: the Images group (`imagesGroup()` returns the definition group): **Channel avatars and banners** and **Video thumbnails** three-mode dropdowns (deliberately NOT gated on the views toggle; avatar and banner are separate checkboxes under Channels.md fields), the **Blurred thumbnails** id list, and the **Blur age-restricted videos** toggle (default on; the native dashboard and the native note views read it and the list live, so switching changes the drawing with no sync and the `sensitive` field stays on the bullets) + the **Images folder** row, whose definition carries `visible: () => downloadsOn(settings)` so it renders only while one of the two is set to Download. Each mode row calls `host.refresh()` only when its change flips that predicate, so the folder row appears or disappears without a jump on every other select.
    - `dashboardPage.ts`: Dashboard sub-page (one **Dashboard location** dropdown with Off/Note/Tab, then the **Hero banner** row, the **Banner crop** preview row directly under it, section checklist, and mode-conditional heading icons). Changing the mode saves, calls `applyDashboardMode()`, and re-renders the page. The heading shows **Open dashboard tab** only for Tab and **Write dashboard note now** only for Note. The Hero banner row sits right under the mode row and saves without rewriting: the pick is read live by the native block and view, so Dashboard.md never changes for it. The pick row's `onPick` hook repoints the crop preview below rather than re-rendering the page (which would drop the scroll position).
    - `viewsPage.ts`: the Views in notes sub-page (the master toggle that strips or folds the native fences, the five layout dropdowns from `LAYOUT_ROWS`, the **Shorts in views** row, the **Removed in views** row, **Sort order**, and **Items per page**). Every row except the toggle is read live at render time and needs no sync; **Shorts in views** drives both the video note views and the dashboard feed, so its description names both and points at **Identify Shorts** for anyone who sets it before any bullet carries the field. **Removed in views** is read live by the four video views and defaults to **Hide removed**, preserving the views' behaviour before the control existed; the toolbar control in each video note writes the same slot.
    - `playlists.ts`: the Playlists group (`playlistsGroup()` returns the definition group: one page door whose desc is computed from the live catalog and backed-up count, plus the watch-later dropdown, the **Removed videos in notes** global mode dropdown that saves and rewrites every tracked note offline, and a **Removed videos** page door). The two system-list toggles moved onto the backup page, so this group no longer repeats them.
    - `playlistBackup.ts`: the **Backed-up playlists** sub-page, the single place that answers which playlists get notes. It groups `playlistCatalog` by `saved` into **Created by me** and **Saved from other channels**, adds **System lists** for the two `SYSTEM_PLAYLISTS` entries (resolved title from `state/playlists.json`, else the table's fallback, with a toggle over `likedVideosEnabled`/`likedMusicEnabled`; the catalog and the tracked arrays never carry these ids), and adds **Not resolved yet** for tracked or imported ids the latest catalog did not resolve (title from `state/playlists.json`, else the raw id, with the two system lists excluded because their own toggles own them). Every ordinary playlist row gets one toggle over `trackedPlaylists`. The watch-later pick's row is toggle-disabled because sync always backs it up. Rows whose id is in `importedPlaylistIds` carry a trash button (`removeImportedPlaylistId()` forgets the import and stops backing it up). The refresh icon refetches the catalog and repaints the page; the collector is rendered below as a collapsed section.
    - `removedVideos.ts`: the removed-videos entries: a declarative **Removed videos** page with a **Clear archive** row (confirm, wipe `state/purged.json`, rewrite notes so the counts drop) and one nested sub-page per playlist (its desc shows active removed count, archive count, and resolved mode). A playlist page holds the **Same as global / Keep / Count only** override (saving then rewriting that one note), active removed entries with **Purge** (move to the archive; the bullet disappears), and archived entries with **Restore** (move back); the archive list also shows playlists that are not tracked. `rewriteRemovedNotes()` is the shared save-and-Notice wrapper the landing global row and the per-playlist page both call.
    - `collectPage.ts`: saved-playlist-ID collector, rendered as the collapsed **Add missing saved playlists** section of the backup page with Mode 1 steps/select-and-copy (the script is highlighted for the user to copy with Ctrl+C; the plugin never touches the clipboard) + textarea and Mode 2 Web viewer open/collect buttons. Imported ids are forgotten from this section's flow rather than a separate card: they join their group on the page once resolved.
    - `syncSection.ts`: the Sync group (`syncGroup()` returns the definition group): sync interval in minutes (default 360, minimum 10, committed on blur or Enter and raised to the minimum, evaluated by the one minute poll), quota soft limit, Sync now. All three validate before storing, which is why they stay `render` rows rather than native `control` ones.
- `src/types.ts` / `src/json.ts`: shared types + `SyncError`; type-safe JSON narrowing helpers (no `any`).

### Standalone Windows runner (built here, never shipped)

- Lives in `headless/`, bundled by `scripts/build-cli.mjs` into `dist/lifeline-sync.exe` with Node 26's `node --build-sea`. It is **not** part of the community plugin: no manifest bump, no install from inside the plugin, and no entry in the community catalog. Its Inno Setup installer is published on a separate `runner-<version>` release, so the plugin release keeps only the three plugin files.
- `headless/main.ts`: the CLI (`login`, `sync [--force]`, `gate`, `status [--json|--tray|--card]`, `check`; exit 0 ok/skip, 1 sync failed, 2 config/check). `gate` prints one line, `gate run|skip <reason>` (`free`, `obsidian`, or `obsidian-plugin`), and reads only local state, so the tray host can ask it before spawning a full run. `headless/host.ts` builds an object shaped like `LifelinePlugin` from the plugin's own `data.json`, `state/`, and `manifest.json`, and calls the shared `runSync()`; the single `as unknown as LifelinePlugin` cast is the boundary. `headless/obsidianShim.ts` is the `obsidian` alias for the CLI bundle (`requestUrl` over `fetch`, `Notice`, `normalizePath`, `TFile`/`TFolder`, and a `window` timer polyfill), and `headless/fsVault.ts` is the filesystem vault and adapter behind it.
- `headless/config.ts` (paths, `config.json`, rotating text log, `LIFELINE_SYNC_HOME` override), `headless/credentials.ts` (DPAPI `credentials.dat` plus a legacy `client-import.dat`, through `src/dpapi.ts`), `headless/runnerAuth.ts` (the runner's own access token, using `src/oauth.ts`), `headless/login.ts` (loopback consent from a terminal; consumes a legacy client import), `headless/status.ts` (read-only report: terminal lines, JSON, the ASCII tray tooltip, and the flat `key=value` feed behind `status --card`), `headless/process.ts` (`tasklist` check for Obsidian.exe), `headless/pluginState.ts` (whether this vault is actually covered: `community-plugins.json` names `lifeline` and Obsidian's `obsidian.json` marks the vault open; both fall back to "covered" when unreadable, so a doubtful gate skips instead of double-writing), `headless/runnerState.ts` (the persisted 15 minute doubling backoff, since each invocation is a new process; a success deletes it, `--force` bypasses it).
- `host/`: the C# tray host, a .NET 10 WPF app published self-contained as `dist/lifeline-sync-host.exe`. `TrayHost.cs` owns the `NotifyIcon`, the one minute `DispatcherTimer`, the context menu, the gate, pause, and the two windows; it never computes due times or backoff, so #42's interval rule lives only in TypeScript. It reads `status --card` for both the tooltip and the card (`--tray` only as a fallback when the card feed is unavailable), and a single left-click opens `StatusCardWindow` instantly from the cached feed, then refreshes it in the background (waiting for the 100 MB status process before showing the window is what used to make the click slow). The card is borderless, always-on-top near the pointer, DWM-rounded, with a status badge, a live countdown and interval progress bar, last-run counts, a context line (pause, backoff, version mismatch, state error, or who owns syncing), and **Sync now**, **Pause 1h** or **Resume**, **Open log**, and **Config** buttons; right-click opens a minimal text-only dark menu drawn by `DarkMenuRenderer` (muted status header, no icons, thin separators, small anti-aliased DWM rounding), with a disabled status header, and Esc or a click elsewhere closes the card. The card is built offscreen at startup, hidden when dismissed, and reused, so the first click only updates data, positions, and shows (about 125 ms here), and `Memory.Trim()` (`GC.Collect` plus `EmptyWorkingSet`) runs after startup and after the card hides. The idle working set stays around 7 MB, while the retained window keeps roughly 56 MB committed. A manual **Sync now** first runs `lifeline-sync.exe gate`; on `skip` it shows `NoticeWindow` (dark card, **Switch to Obsidian** and **Close**), whose primary action calls `Obsidian.Focus()` (largest titled Obsidian window, restore if minimized, `SwitchToThisWindow` fallback). Automatic ticks launch the runner directly so an idle minute still costs one process, not two. `Runner.cs` starts every command hidden and reads UTF-8 output, `CardData.cs` parses the flat feed, `LIFELINE_SYNC_HOME` is honored, and `LIFELINE_HOST_PREVIEW=card` opens the card at startup for screenshots and support. `scripts/install-task.ps1` copies both exes to `%APPDATA%\lifeline-sync` and registers one at-logon task with no execution time limit that restarts the host on failure; there is no repetition trigger. With `-NoCopy` it registers the task against exes already in the source folder, which is how `installer/lifeline-sync.iss` keeps them in `C:\Program Files\Lifeline Sync` while config, logs, and DPAPI data stay in `%APPDATA%\lifeline-sync`. `assets/lifeline.ico`, generated from `assets/yt_lifeline.svg`, is the host, tray, and README icon: the WPF project embeds it as its application icon, the tray reads it back with `Icon.ExtractAssociatedIcon`, and the card header uses the same handle. `assets/lifeline-sync.ico`, generated from `assets/nodejs_lifeline.svg`, is applied by `rcedit` to `lifeline-sync.exe` together with its version info; the Node logo credit is in `CREDITS.md`. The SVG combines the YouTube shape with the Noun Project lifeline; the Arijit Adak (CC BY 3.0) and YouTube trademark credit is in `CREDITS.md` and on the wiki page. The same design, rendered to `assets/lifeline.png`, is the README header.
- The runner uses the plugin's `data.json`, `state/`, `sync-log.json`, and `manifest.json` as-is, with `DEFAULT_SETTINGS` merged and the pure normalizers applied. It does **not** run `runLegacyMigration()`; the docs say to open Obsidian once after upgrading before enabling the runner. It refuses to run when the exe's embedded version and the vault's `manifest.json` disagree.
- The runner's `login` prompts for the OAuth client ID and secret with echo off when no stored credentials or legacy `client-import.dat` exist, then stores its own DPAPI credentials. The plugin never writes or reads the runner's credential files. The refresh token is never shared, so each host keeps its own.
- The runner never reads Obsidian's secret storage directly; its own DPAPI credentials are separate and live outside the vault. It skips while Obsidian has this vault open with Lifeline loaded (Obsidian on another vault, or with the plugin disabled, does not block it), and both hosts serialize writes through `src/syncLock.ts`.
- `npm run build:cli` type-checks and builds it; the WPF host needs the .NET 10 SDK, and the setup needs Inno Setup. `dist/` is gitignored.

### Invariants

- Never persist secrets anywhere in the vault; the `state/` folder (plugin folder) holds sync state only.
- Never abort a whole sync because one fetch or write failed; record per-resource errors and continue.
- Keep native `fetch` for API calls; state sentinel `trackedPlaylists === null` means "track everything on first fetch".
- Automatic sync is a poll, not a daemon. While Obsidian is open it checks at most a minute apart (and exactly at the due time) and syncs only when `state.lastSuccessAt` is older than `syncIntervalMinutes`; a failed automatic run backs off 15 minutes, doubling to a 2 hour cap, and success stays silent while warnings and failures post a Notice. The plugin's timer stops when Obsidian closes; a closed vault needs the standalone runner.
- Notes stay Dataview-queryable: one bullet per video or channel with bracketed inline fields (`[title:: …] [date:: …]`), rendered in `src/markdown.ts`.
- While **Views in notes** is on, each generated note keeps its frontmatter, H1, and view block, and its bullets live in the companion `Name.data.md` (`type: lifeline-data`) beside it. That split is what makes opening a note cheap: on a real vault, 289 field-heavy bullets cost the note body 150 to 250 ms on every open, against 5 to 50 ms for the view itself. The views read the companion with the native parser, the native dashboard reads sync state directly, and Dataview queries about videos and channels target `type: lifeline-data`. Turning the views off folds the bullets back into the note and trashes the companion, so no note is ever left empty, and the views-off output stays the single-file layout.
- Upgrading from a DataviewJS build is a one-time offline migration. It rewrites only the view fences and generated notes, never the bullet schema, frontmatter, or companion layout, and it deletes only the known generated `.js`/`.css` names in the retired Script and Styles folders. It skips the note rewrite when the state backup is incomplete, the output folder is unset, or there is no sync state, and it sets `formatVersion` only after a clean pass. The retired folder keys are dropped only after the sweep succeeds.
- Playlist notes list only watchable videos, except in **Keep** mode, where removed videos (but never unavailable ones) are appended after the live bullets with `[removed:: true]` and, when known, `[removed_on:: ...]` (a journal link under the same rule as `date`). **Count only** hides them as before. Unavailable and removed entries stay in `state/playlists.json` (the backup) and surface as the disjoint frontmatter counts `unavailable_count` and `removed_count`; `removed_mode: keep|count` makes each note self-describing, and the native dashboard resolves the same mode from settings to decide whether removed videos are hidden or already drawn. A video that returns upstream clears `removed` and `removedOn`, and any archive copy is pruned. **Purge** moves an entry out of `state/playlists.json` into the disposable `state/purged.json`; the note stops drawing its bullet but `video_count` and `removed_count` still include it until **Clear archive** (or deleting the file) forgets it, and **Restore** moves it back. Both modes and purge/restore/clear rewrite the affected notes offline (no network, no quota). The note views keep `removed` bullets in their row set but hide them by default behind the **Removed** control (**All**, **Live** = default, **Removed**); the dashboard never draws a removed bullet and only counts the ones a Count-mode note hides. A purged entry is never in the note, so no view can draw it either way.
- An unavailable flag is never taken from one playlist row on faith. A row that newly arrives as a `Deleted video`/`Private video` placeholder, or a new entry that arrives that way, is confirmed with `videos.list` first: an id that still resolves with a real title is live and keeps its bullet, its downloaded thumbnail, and its last known title (an existing record never accepts a placeholder as its title), while a genuinely dead id does not resolve and stays unavailable. The check runs only on the transition, so a playlist that always holds dead entries pays it once per entry, and a failed lookup leaves the placeholder standing, because silence is not evidence either way. The thumbnail sweep has the same one-run grace: an entry that only became unavailable now keeps its downloaded file until the following run, so even a wrong flag that slips past the confirmation costs no image, while a real deletion is swept one run later.
- The two system-list notes are opt-in and off by default. `LL` and `LM` are added to a run's working tracked/imported sets only while `likedVideosEnabled`/`likedMusicEnabled` is on; normal operation writes nothing into `trackedPlaylists` or `importedPlaylistIds`. Their **System lists** rows on the backup page mirror a legacy hand-tracked id as on and clean it out of both arrays when touched, so that row is the single control. Routing keys on the id, so an install that still hand-tracked either list lands in `Liked Videos.md`/`Liked Music.md`, and any stale `Playlists/<fileName>.md` is swept. Both notes write `type: lifeline-liked` (the playlist path stays `lifeline-playlist`, byte-identical), which keeps them out of the Dashboard's playlist panel, feed, and counts. Turning a toggle off stops its fetch and leaves the note in place as a backup. A metadata failure falls back to the fixed "Liked Videos"/"Liked Music" title, never the raw id.
- All five note-view features default to `off`. Apart from the removed-video frontmatter and bullets above, with `noteViews` off, `channelAvatars` off, `videoThumbnails` off, every `videoFields` toggle off, and **Identify Shorts** off, the note output must stay byte-identical to pre-feature output, with one deliberate exception: `noteChunkSize` is on by default (see the next bullet). **Identify Shorts** defaults to **Confirm with YouTube**, so a fresh install deliberately adds `duration` and `short` to the bullets it classifies; setting it to Off writes neither and strips both on the next sync. The three `videoFields` toggles default **on**, because the facts they record (especially the upload date) are unrecoverable once a video is deleted: a default install writes `published`, plus `blocked`/`live`/`upcoming` where they apply, and turning a toggle off strips only its field on the next sync.
- Long notes are written as independent lists every `noteChunkSize` bullets (default 200; 0 turns it off), alternating the `-`, `*`, and `+` markers with no blank line and no visible separator. This is the one output change that is on regardless of the opt-in features, because the note's own list is what Obsidian has to render: a single giant list is built in one shot and kept in the DOM, while separate lists let the reading view unload and reload blocks. Setting the size to 0 restores the single-list output on the next sync. Every item stays a normal list item, so `file.lists`, the views, the Dashboard, and Dataview queries are unchanged, and with the views on it is the companion data note's list that gets chunked; `registerNoteChunkStyle()` tags the reading-view blocks and `styles.css` collapses their margins so the chunks still read as one continuous list.
- Shorts detection never guesses. A video longer than 180 seconds is answered by the ceiling with no request; anything shorter is read from the watch page's `og:url` (falling back to `canonical`), and an ambiguous page leaves `short` absent so a later sync retries. `duration` and `short` live on the video record in `state/playlists.json`, gated per `metaVersion`, so each video costs at most one page request across its life (an unclassified one retries). No run makes more than `SHORTS_PROBE_LIMIT` page requests, spaced by a randomized 150-400 ms gap, with each answer written onto every record of that video and `state/playlists.json` checkpointed every 25 probes, so a run killed mid-queue keeps what it paid for. The default makes no API quota call beyond the existing `videos.list` metadata pass, and the first run that probes raises exactly one Notice naming the setting.
- Video facts never guess either. `published` comes from `contentDetails.videoPublishedAt` (the upload date, not the added-on date) and is written as plain ISO text, never a journal wikilink. `blocked` is written only when `regionRestriction` is not in doubt: an `allowed` allowlist, or a `blocked` list at or above `GLOBAL_BLOCK_MIN_COUNTRIES` (200). A partial block list writes nothing, because YouTube does not say which country the user is in. `live`/`upcoming` come from `snippet.liveBroadcastContent`; a `P0D` duration keeps either out of Shorts classification. All four ride the existing `videos.list` pass (widened to `snippet,contentDetails`, still 1 unit per 50 ids) and its `metaVersion` sentinel; `published` rides the existing `playlistItems.list` row instead, so no extra call or quota is added. The three layouts draw `blocked` and `upcoming` distinctly, `published` beside the added date (Cinema pill, Ticket meta, Ledger column) and in its own search scope, while `live` is never drawn.
- Image data lives in the bullets as `avatar_url`/`avatar`, `thumbnail_url`/`thumbnail`, and channel `banner_url`/`banner` inline fields, never as `![](...)`/`![[...]]` embeds, and never in a generated file; the view issues no fetch of its own (it only sets an `<img>` src, local file or remote URL). The fields are written for any vault, Dataview or not, so `channelAvatars`/`videoThumbnails` are never gated behind the `noteViews` toggle; only the drawing of the picture happens in the views, so with the views off the bullets carry the data but no picture. The channel pair is gated a second time by `channelsFields.avatar`/`channelsFields.banner` (both default on, so existing installs keep writing them), which is how the mode and the per-field choice stay independent; playlist thumbnails have no such checklist and are gated only by their mode. A video bullet's `avatar_url`/`avatar` follows `channelAvatars` alone (never `videoThumbnails`) and exists only while its channel has no row in Channels.md, so subscribing drops those fields on the next sync and the view joins the face from Channels.md instead. An unsubscribed channel is never downloaded, so that face is `avatar_url` only and the sync deletes any file an earlier build saved for it. A removed video never carries the local `thumbnail` field: the renderer writes only `thumbnail_url` for it, and the sync deletes its downloaded copy from that playlist's thumbnails folder, so the bullet keeps a working online picture without keeping a dead file. A Short follows the same rule while Identify Shorts is on: its landscape frame is cropped by every layout, so `allowsLocalThumbnail()` (the one predicate the renderer and the download pass share) keeps `thumbnail_url` only, and sync skips the fetch and deletes an existing copy.
- One bad image degrades one bullet: the `*_url` field is always written when a URL exists, and the local field only when the file really exists, so the view falls back from local to remote to none.
- Blurring is a rendering choice, never a field edit: `[sensitive:: true]` is written for every age-restricted video and every video in **Blurred thumbnails**, and it stays on age-restricted bullets when **Blur age-restricted videos** is off. The native dashboard and the native note views decide at render time from that live toggle and the live manual list, resolving the video id from the title link, so age-restricted videos stay tagged but only manually listed ones blur. A bullet with no link falls back to the age-restriction rule.
- Downloaded images are validated by magic bytes (JPEG `FF D8 FF`, PNG `89 50 4E 47`, `RIFF`+`WEBP` at offset 8, `GIF8`) rather than by status code or size, written as `.jpg` regardless of the real type, and skipped when the file already exists.
- Releases: bump `manifest.json` + `versions.json` with `npm version <version>`, which also seeds `changelog/<version>.md` from `changelog/TEMPLATE.md` and `changelog/runner-<version>.md` from `changelog/TEMPLATE-runner.md` (replacing `{{version}}`), then stages all of them. Write both release bodies before tagging. GitHub release tag = version (no `v` prefix); attach `main.js`, `manifest.json`, `styles.css` (when present) to the plugin release. `.github/workflows/release.yml` fails when the tag and manifest version disagree, when either changelog file is missing or empty, or when either still contains the `<!-- fill in before tagging -->` marker. Otherwise it uses `<version>.md` as the plugin draft body and `runner-<version>.md` as the runner draft body, with no composition. It builds the runner on `windows-latest` (Node 26, .NET 10 SDK, Chocolatey Inno Setup) and publishes `Lifeline-Sync-Setup-<version>.exe` on a separate `runner-<version>` draft release. The workflow triggers on version tags only, so `runner-*` tags do not start another plugin release.
- `npm run deploy` builds and copies artifacts into the personal vault (local convenience; `GITHUB_DIR` is the GitHub *root*, and the script derives `<GITHUB_DIR>/Obsidian/Zettelkasten/.obsidian/plugins/lifeline` from it rather than treating `GITHUB_DIR` itself as the target). The user runs it, never an agent: verification stops at `npm run build`, `npm run lint`, and `npm run check`, because deploy writes into a vault.


## Environment & tooling

- Node.js: use current LTS (Node 18+ recommended).
- .NET 10 SDK: needed only by `npm run build:cli`, for the WPF tray host. The plugin build does not use it.
- **Package manager: npm** (required for this sample - `package.json` defines npm scripts and dependencies).
- **Bundler: esbuild** (required for this sample - `esbuild.config.mjs` and build scripts depend on it). Alternative bundlers like Rollup or webpack are acceptable for other projects if they bundle all external dependencies into `main.js`.
- Types: `obsidian` type definitions.

**Note**: This sample project has specific technical dependencies on npm and esbuild. If you're creating a plugin from scratch, you can choose different tools, but you'll need to replace the build configuration accordingly.

### Install

```bash
npm install
```

### Dev (watch)

```bash
npm run dev
```

### Production build

```bash
npm run build
```

### Standalone runner build

```bash
npm run build:cli
```

Type-checks the whole project, bundles `headless/` into `dist/lifeline-sync.cjs`, builds `dist/lifeline-sync.exe` with Node 26's `--build-sea`, applies `assets/lifeline-sync.ico` and version info with `rcedit`, and publishes `host/` as a self-contained single-file WPF exe with `dotnet publish` (compressed and extract-all, which keeps idle memory low). It needs the .NET 10 SDK and never touches a vault.

`npm run build:installer` builds the optional Inno Setup 6.7+ installer for other Windows users. It expects `dist` to be built, puts the exes in `C:\Program Files\Lifeline Sync`, keeps config, logs, and DPAPI data in `%APPDATA%\lifeline-sync`, and warns when `ISCC.exe` is missing (it fails instead in CI). The wizard follows the Windows light/dark appearance with the Lifeline mark watermarked on every page; `scripts/generate-wizard-images.mjs` regenerates that artwork from `assets/yt_lifeline.svg` through the Edge/Chrome headless screenshotter, so it needs no npm or Python packages. The setup is published on a separate `runner-<version>` release, never on the plugin release or in the community catalog; sign it before distributing.

## Linting

- ESLint is preconfigured with `eslint-plugin-obsidianmd` for Obsidian-specific rules.
- Run `npm run lint` to lint the project.
- Run `npm run check` to verify `manifest.json` `fundingUrl` matches `SPONSOR_URL` in `src/constants.ts`.
- A GitHub Action automatically lints every commit on all branches.

## File & folder conventions

- **Organize code into multiple files**: Split functionality across separate modules rather than putting everything in `main.ts`.
- Source lives in `src/`. Keep `main.ts` small and focused on plugin lifecycle (loading, unloading, registering commands).
- **Current file structure**:
    ```
    src/
      main.ts               # Plugin entry point, lifecycle only
      autoSync.ts           # Automatic sync: launch attempt, due-time timer, failure backoff
      constants.ts          # Shared repository, issue, release, sponsor, and security links
      auth.ts               # Google OAuth 2.0 loopback flow + keychain secrets
      oauth.ts              # Shared Google token requests (plugin + runner)
      dpapi.ts              # Shared Windows DPAPI encrypt/decrypt
      syncLock.ts           # Cross-process state/sync.lock claim/wait/release
      youtubeApi.ts         # Quota-aware YouTube Data API v3 client
      shorts.ts             # Shorts detection: duration ceiling + watch-page og:url read
      sync.ts               # Sync orchestration, state diffing, vault writes, thumbnail downloads
      migration.ts          # One-time DataviewJS note upgrade + retired asset sweep
      markdown.ts           # Pure Markdown renderers + image fields + output path helpers + long-note chunking
      dashboard.ts          # Dashboard.md renderer (frontmatter + native fence)
      dashboard/            # Native dashboard: constants.ts, mode.ts, model.ts, build.ts, render.ts, block.ts, view.ts, open.ts, apply.ts
      views/                # Native note views
        kind.ts             # Five kinds, lifeline-* fences, paging bounds
        parse.ts            # Bullet inline-field parser
        model.ts            # Links, dates, images, search scopes, sortable rows
        render.ts           # Poster/Chips/Table layouts + toolbar
        block.ts            # MarkdownRenderChild per fence, repaints live
        events.ts           # Shared lifeline:views-changed signal
      noteChunkStyle.ts     # Reading-view post-processor that tags the chunked bullet blocks
      systemPlaylists.ts    # LL/LM system-list table: ids, note paths, view kinds, settings keys, fallback titles
      collector.ts          # Shared saved-playlist collector script source
      playlistIds.ts        # Lenient saved-ID parsing + imported-ID helpers
      purgedState.ts        # state/purged.json archive + purge/restore/migration helpers
      stateStore.ts         # state/ folder persistence: load/save per group, corrupt copies, state.json migration
      webviewCompat.ts      # Web viewer core-plugin helpers + tab finder
      settings/             # Settings tab: one file per group and sub-page
        index.ts            # LifelineSettingTab: getSettingDefinitions() + refresh()
        types.ts            # LifelineSettings + defaults + field checklists
        ui.ts               # Shared builders (group, renderRow, pageDefinition)
        folderPicker.ts     # Typeahead + browse-button folder rows
        channelPicker.ts    # Typeahead + browse + clear hero-banner channel row
        heroFocus.ts        # Banner crop preview (click/arrow to set object-position)
        account.ts          # Google account group + Credentials sub-page
        notes.ts            # Notes group + field sub-pages (Channels.md, video bullets)
        viewsPage.ts        # Views in notes sub-page: toggle, layouts, Shorts, Removed, sort, paging
        images.ts           # Images group + conditional images-folder row
        dashboardPage.ts    # Dashboard sub-page
        playlists.ts        # Playlists group (page door, watch-later, removed videos)
        playlistBackup.ts   # Backed-up playlists page: created/saved/system groups + collector
        removedVideos.ts    # Removed-video modes, per-playlist overrides, purge page
        collectPage.ts      # Saved-playlist collector, collapsed section on the backup page
        syncSection.ts      # Sync group
        support.ts          # Support group + sponsor, issues, releases, and version page
      support/              # Support prompts
        prompt.ts           # One-time post-update prompt (lastSeenVersion)
        updateModal.ts      # Support modal + Sponsor button label
      types.ts              # Shared types + SyncError
      json.ts               # Type-safe JSON narrowing helpers (no `any`)
      ui/
        syncLogModal.ts     # Read-only viewer for sync-log.json
        confirmModal.ts     # Confirm dialog for destructive settings actions
    headless/               # Standalone Windows runner: built here, never shipped
      main.ts               # CLI: login, sync, gate, status, check
      host.ts               # LifelinePlugin-shaped host over fs vault + data.json
      obsidianShim.ts       # obsidian module shim for the CLI bundle
      fsVault.ts            # FsVault/FsAdapter/TFile/TFolder
      config.ts             # %APPDATA% config, paths, rotating text log
      credentials.ts        # DPAPI credentials + client-import.dat
      runnerAuth.ts         # Runner access token (uses src/oauth.ts)
      login.ts              # Loopback OAuth from a terminal
      status.ts             # Read-only status, JSON, and tray text
      process.ts            # Obsidian.exe detection
      pluginState.ts        # Vault open + Lifeline enabled probe (the gate)
      runnerState.ts        # Persisted failure backoff
      atomic.ts             # Atomic text writes
    scripts/
      build-cli.mjs         # esbuild + --build-sea + rcedit + dotnet publish
      build-installer.mjs   # Inno Setup build (optional, separate asset)
      generate-wizard-images.mjs # Wizard artwork from yt_lifeline.svg via headless Edge
      install-task.ps1      # Logon task install and removal
      check-funding.mjs     # fundingUrl guard
    host/                   # WPF tray host, built here and shipped with the runner
      Lifeline.Host.csproj
      App.xaml
      App.xaml.cs
      Theme.xaml            # palette and button styles
      TrayHost.cs           # tray icon, minute tick, menu, gate, pause, windows
      DarkMenuRenderer.cs   # dark tray menu palette and hover
      Runner.cs             # hidden runner commands, UTF-8 output
      CardData.cs           # flat status --card parser
      StatusCardWindow.xaml # the flyout
      StatusCardWindow.xaml.cs
      NoticeWindow.xaml     # gate dialog
      NoticeWindow.xaml.cs
      Obsidian.cs           # bring the Obsidian window forward
      Memory.cs             # GC + EmptyWorkingSet trim
      app.manifest          # PerMonitorV2 DPI
    changelog/              # One plugin and one runner note per release
      README.md
      TEMPLATE.md
      TEMPLATE-runner.md
      0.7.0.md              # Plugin release body (earlier versions backfilled)
      runner-0.7.0.md       # Runner release body, including install steps
    installer/
      lifeline-sync.iss     # Inno Setup script: Program Files + APPDATA layout
      README.txt            # InfoBeforeFile shown by the setup
      wizard-back-light.png # WizardBackImageFile
      wizard-back-dark.png  # WizardBackImageFileDynamicDark
      wizard-small.png      # WizardSmallImageFile
    assets/
      yt_lifeline.svg       # YouTube + lifeline source (credit in CREDITS.md)
      lifeline.png          # README header render
      lifeline.ico          # Tray and host executable icon
      nodejs_lifeline.svg   # Node + lifeline source (credit in CREDITS.md)
      lifeline-sync.ico     # Console runner icon
      nodejsStackedDark.svg # Node logo source
    ```
- **Wiki source**: `wiki/` holds the Markdown for the GitHub wiki. `wiki/_Sidebar.md` and `wiki/_Footer.md` are layout files, and `wiki/README.md` is repository-only. A push to `master` that changes `wiki/**` runs `.github/workflows/wiki.yml`, which mirrors the folder to `Aaqil101/obsidian-lifeline.wiki.git`. Wiki UI edits are not synced back and are overwritten on the next publish.
- **Do not commit build artifacts**: Never commit `node_modules/`, `main.js`, `dist/` (the runner exe, bundle, and SEA config), or other generated files to version control.
- Keep the plugin small. Avoid large dependencies. Prefer browser-compatible packages.
- Generated output should be placed at the plugin root or `dist/` depending on your build setup. Release artifacts must end up at the top level of the plugin folder in the vault (`main.js`, `manifest.json`, `styles.css`).

## Manifest rules (`manifest.json`)

- Must include (non-exhaustive):
    - `id` (plugin ID; for local dev it should match the folder name)
    - `name`
    - `version` (Semantic Versioning `x.y.z`)
    - `minAppVersion`
    - `description`
    - `isDesktopOnly` (boolean)
    - Optional: `author`, `authorUrl`, `fundingUrl` (string or map)
- Never change `id` after release. Treat it as stable API.
- Keep `minAppVersion` accurate when using newer APIs.
- Canonical requirements are coded here: https://github.com/obsidianmd/obsidian-releases/blob/master/.github/workflows/validate-plugin-entry.yml

## Testing

- Manual install for testing: copy `main.js`, `manifest.json`, `styles.css` (if any) to:
    ```
    <Vault>/.obsidian/plugins/<plugin-id>/
    ```
- Reload Obsidian and enable the plugin in **Settings → Community plugins**.

## Commands & settings

- Any user-facing commands should be added via `this.addCommand(...)`.
- If the plugin has configuration, provide a settings tab and sensible defaults.
- Persist settings using `this.loadData()` / `this.saveData()`.
- Use stable command IDs; avoid renaming once released.

## Versioning & releases

- Bump `version` in `manifest.json` (SemVer) and update `versions.json` to map plugin version → minimum app version.
- Create a GitHub release whose tag exactly matches `manifest.json`'s `version`. Do not use a leading `v`.
- Attach `manifest.json`, `main.js`, and `styles.css` (if present) to the release as individual assets.
- After the initial release, follow the process to add/update your plugin in the community catalog as required.

## Security, privacy, and compliance

Follow Obsidian's **Developer Policies** and **Plugin Guidelines**. In particular:

- Default to local/offline operation. Only make network requests when essential to the feature.
- No hidden telemetry. If you collect optional analytics or call third-party services, require explicit opt-in and document clearly in `README.md` and in settings.
- Never execute remote code, fetch and eval scripts, or auto-update plugin code outside of normal releases.
- Minimize scope: read/write only what's necessary inside the vault. Do not access files outside the vault.
- Clearly disclose any external services used, data sent, and risks.
- Respect user privacy. Do not collect vault contents, filenames, or personal information unless absolutely necessary and explicitly consented.
- Avoid deceptive patterns, ads, or spammy notifications.
- Register and clean up all DOM, app, and interval listeners using the provided `register*` helpers so the plugin unloads safely.

## UX & copy guidelines (for UI text, commands, settings)

- **Never use em dashes (—)** in code comments, UI strings, docs, or commit messages; use commas, colons, semicolons, parentheses, or separate sentences instead.
- Prefer sentence case for headings, buttons, and titles.
- Use clear, action-oriented imperatives in step-by-step copy.
- Use **bold** to indicate literal UI labels. Prefer "select" for interactions.
- Use arrow notation for navigation: **Settings → Community plugins**.
- Keep in-app strings short, consistent, and free of jargon.

## Performance

- Keep startup light. Defer heavy work until needed.
- Avoid long-running tasks during `onload`; use lazy initialization.
- Batch disk access and avoid excessive vault scans.
- Debounce/throttle expensive operations in response to file system events.

## Coding conventions

- TypeScript with `"strict": true` preferred.
- **Keep `main.ts` minimal**: Focus only on plugin lifecycle (onload, onunload, addCommand calls). Delegate all feature logic to separate modules.
- **Split large files**: If any file exceeds ~200-300 lines, consider breaking it into smaller, focused modules.
- **Use clear module boundaries**: Each file should have a single, well-defined responsibility.
- Bundle everything into `main.js` (no unbundled runtime deps).
- Avoid Node/Electron APIs if you want mobile compatibility; set `isDesktopOnly` accordingly.
- Prefer `async/await` over promise chains; handle errors gracefully.

## Mobile

- Where feasible, test on iOS and Android.
- Don't assume desktop-only behavior unless `isDesktopOnly` is `true`.
- Avoid large in-memory structures; be mindful of memory and storage constraints.

## Agent do/don't

**Do**

- Add commands with stable IDs (don't rename once released).
- Provide defaults and validation in settings.
- Write idempotent code paths so reload/unload doesn't leak listeners or intervals.
- Use `this.register*` helpers for everything that needs cleanup.

**Don't**

- Run `npm run deploy` (it writes into a vault). Verify with `npm run build`, `npm run lint`, `npm run check`, and `npm run build:cli`; the user runs deploy.
- Run `scripts/install-task.ps1` (it registers a Windows scheduled task), run the generated `Lifeline-Sync-Setup-*.exe` (it writes Program Files and registers the task), run `lifeline-sync login` (it opens a browser and stores the user's Google credentials), or run `lifeline-sync sync` against a real vault (network and quota). Build the runner and exercise it against a throwaway copy of a plugin folder instead.
- Introduce network calls without an obvious user-facing reason and documentation.
- Ship features that require cloud services without clear disclosure and explicit opt-in.
- Store or transmit vault contents unless essential and consented.

## Common tasks

### Organize code across multiple files

**main.ts** (minimal, lifecycle only):

```ts
import { Plugin } from 'obsidian';
import { MySettings, DEFAULT_SETTINGS } from './settings';
import { registerCommands } from './commands';

export default class MyPlugin extends Plugin {
	settings!: MySettings;

	async onload() {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			(await this.loadData()) as Partial<MySettings>,
		);
		registerCommands(this);
	}
}
```

**settings.ts**:

```ts
export interface MySettings {
	enabled: boolean;
	apiKey: string;
}

export const DEFAULT_SETTINGS: MySettings = {
	enabled: true,
	apiKey: '',
};
```

**commands/index.ts**:

```ts
import { Plugin } from 'obsidian';
import { doSomething } from './my-command';

export function registerCommands(plugin: Plugin) {
	plugin.addCommand({
		id: 'do-something',
		name: 'Do something',
		callback: () => doSomething(plugin),
	});
}
```

### Add a command

```ts
this.addCommand({
	id: 'your-command-id',
	name: 'Do the thing',
	callback: () => this.doTheThing(),
});
```

### Persist settings

```ts
interface MySettings { enabled: boolean }
const DEFAULT_SETTINGS: MySettings = { enabled: true };

async onload() {
  this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData() as Partial<MySettings>);
  await this.saveData(this.settings);
}
```

### Register listeners safely

```ts
this.registerEvent(
	this.app.workspace.on('file-open', (f) => {
		/* ... */
	}),
);
this.registerDomEvent(activeWindow, 'resize', () => {
	/* ... */
});
this.registerInterval(
	window.setInterval(() => {
		/* ... */
	}, 1000),
);
```

## Troubleshooting

- Plugin doesn't load after build: ensure `main.js` and `manifest.json` are at the top level of the plugin folder under `<Vault>/.obsidian/plugins/<plugin-id>/`.
- Build issues: if `main.js` is missing, run `npm run build` or `npm run dev` to compile your TypeScript source code.
- Commands not appearing: verify `addCommand` runs after `onload` and IDs are unique.
- Settings not persisting: ensure `loadData`/`saveData` are awaited and you re-render the UI after changes.
- Mobile-only issues: confirm you're not using desktop-only APIs; check `isDesktopOnly` and adjust.

## References

- Obsidian sample plugin: https://github.com/obsidianmd/obsidian-sample-plugin
- API documentation: https://docs.obsidian.md
- Developer policies: https://docs.obsidian.md/Developer+policies
- Plugin guidelines: https://docs.obsidian.md/Plugins/Releasing/Plugin+guidelines
- Style guide: https://help.obsidian.md/style-guide
