# Playlists

Lifeline writes one note per backed-up playlist, plus `Watch Later.md`, and optionally `Liked Videos.md` and `Liked Music.md`. This page covers which lists are backed up, how to add playlists the API misses, and what happens when a video leaves a playlist.

## Choose what gets backed up

Open **Settings → Lifeline → Playlists → Backed-up playlists**. The page groups your playlists:

- **Created by me**: playlists you own.
- **Saved from other channels**: playlists you saved.
- **System lists**: Liked Videos and Liked Music, each with its own toggle.
- **Not resolved yet**: tracked or imported IDs the latest catalog did not resolve.

Each ordinary playlist has one toggle over `trackedPlaylists`. Everything is backed up by default on the first sync. The refresh icon reloads the catalog. The watch-later pick is toggle-disabled because sync always backs it up.

Rows whose ID is in `importedPlaylistIds` carry a trash button. The trash forgets the import and stops backing that playlist up.

## Watch Later

YouTube's system Watch Later list is not available through the API. Pick a playlist as your substitute under **Settings → Lifeline → Playlists → Watch later playlist**. Lifeline writes it to `Watch Later.md`.

## Saved playlists

The API returns the playlists you *created*. It can miss playlists you *saved* from other channels, so Lifeline can also collect those IDs from the YouTube page itself.

Expand **Add missing saved playlists** under **Playlists → Backed-up playlists**. There are two ways to fill it:

### Console steps (works everywhere)

The section has four numbered steps for opening `youtube.com/feed/playlists`, opening DevTools, and pasting the script.

1. Select **Select collector script** to highlight it, then press **Ctrl+C**.
2. Expand **Show the collector script** to copy it by hand.
3. Paste the copied array into **Paste the copied array**.
4. Select **Add to backed-up playlists**.

The plugin never touches the clipboard itself. The script scrolls the page to the end, skips Watch Later, Liked videos, and radio/mix links, and prints a JSON array of IDs. Plain lists and mixed text also parse. The count line shows how many IDs were found.

### Web viewer (desktop only)

The **Web viewer** card has **Open in Web viewer**, which opens the playlists page in Obsidian's built-in **Web viewer** core plugin. Enable that plugin under **Settings → Core plugins** if it is off. Lifeline never enables core plugins itself.

Sign in there in your own browser session, then select **Collect from tab**. Lifeline runs the same collector in that tab and adds the IDs. If Google asks for sign-in inside that tab, Lifeline stops and asks you to sign in there yourself.

### What happens to imported IDs

Imported IDs are stored in `data.json`. They join the matching group on the same page, **Created by me** or **Saved from other channels**, once their title resolves. An ID that the latest list did not resolve stays under **Not resolved yet** until the next sync retries it.

Lifeline never handles your Google login, and the collector never reads cookies or storage.

## Liked videos and Liked music

Two opt-in toggles under **Playlists → Backed-up playlists → System lists** back up the lists YouTube gives you no export for:

- **Liked Videos** (`LL`) writes `Liked Videos.md` from the thumbs-up list.
- **Liked Music** (`LM`) writes `Liked Music.md` from YouTube Music's liked songs.

Both are off by default. They are read through the same `playlistItems.list` path as any other playlist, so every bullet keeps a real `date` from the day the item was added. Removed entries, Shorts fields, video bullet fields, thumbnails, and channel faces all behave exactly as they do in a playlist note.

Their frontmatter type is `lifeline-liked`, which keeps them out of the Dashboard's playlist count, playlists panel, and new-since-sync feed.

The two IDs are undocumented, so Google could refuse them without notice. A refusal costs that one list for that run; the other lists still sync, and the existing note stays on disk. Turning a toggle off stops the fetch and leaves the note as a backup.

The toggles keep their state in `likedVideosEnabled` and `likedMusicEnabled`. An install that hand-tracked `LL` or `LM` still gets the dedicated note, and touching that system list's row cleans the old entry out of `trackedPlaylists` and `importedPlaylistIds`, so the toggle is the only control.

## Removed videos

A video that leaves a playlist upstream stays in `state/playlists.json` as part of the backup. **Playlists → Removed videos in notes** decides what the note does with it:

```markdown
- [title:: [Video Title](https://www.youtube.com/watch?v=abc123)] [channel:: [Blender Guru](https://www.youtube.com/channel/UCxyz)] [date:: 2026-01-05] [removed:: true] [removed_on:: 2026-02-14]
```

- **Keep** (default): the removed video stays in the note as a bullet after the live videos, marked `removed` and, when known, `removed_on`. Every other field stays as it was, the thumbnail is never downloaded again, and any local thumbnail already on disk is deleted. The bullet then carries `thumbnail_url` only, so its picture still draws online.
- **Count only**: the bullet disappears and only `removed_count` reports it.

Frontmatter records the resolved choice as `removed_mode: keep` or `removed_mode: count`, so a note is self-describing.

### Per-playlist overrides

**Playlists → Removed videos** lists every playlist as its own page. Open one to see the videos it lost, set its **Same as global / Keep / Count only** override, and act on individual entries.

- **Purge** moves an entry out of `state/playlists.json` and into `state/purged.json`. Its bullet leaves the note.
- **Restore** moves it back so the bullet returns.
- The entry still counts in `video_count` and `removed_count` while it is in the archive.

Changing a mode, purging, or restoring rewrites the affected notes immediately, with no sync, no network, and no quota.

### The archive

`state/purged.json` is a view-only history of what you deleted, not a second backup. The Removed videos page has a **Clear archive** button.

Clearing it, or deleting the file yourself, forgets those entries: they disappear from that page, can no longer be restored, and their contribution to `video_count` and `removed_count` drops on the next rewrite. Keep-mode bullets are unaffected, because archived entries were never drawn.

A missing file is treated as an intentional wipe. A corrupt file is copied aside before the archive starts empty.

`removed_on` follows the same journal rule as other dated fields: it opens that day's note when the note exists. A video removed before this version has no `removed_on` field until it returns and is removed again.

Unavailable videos stay count-only in both modes. The dashboard never draws a removed bullet, and the note views hide them by default but can show them with the **Removed** control. See [Views in notes](Views-in-notes).

## Related pages

- [What gets written](What-gets-written)
- [Views in notes](Views-in-notes)
- [Dashboard](Dashboard)
- [Syncing and quota](Syncing-and-quota)
