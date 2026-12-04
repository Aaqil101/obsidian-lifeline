# Views in notes

**Views in notes** is an opt-in toggle, off by default, on the **Notes → Views in notes** sub-page.

When it is on, a live view replaces the entry list in `Channels.md`, in every playlist note, in `Watch Later.md`, and in the two liked notes. The entries themselves move into the companion data note beside each note. See [Where the entries live](What-gets-written#where-the-entries-live).

Each note type keeps its own native block:

- `lifeline-channels`
- `lifeline-playlists`
- `lifeline-watchlater`
- `lifeline-liked`
- `lifeline-liked-music`

The views need no community plugin. Turning the toggle off removes the view blocks from the notes and folds the entries back into them.

## Layouts

Each note type has its own layout row on the same sub-page: **Channels layout**, **Playlists layout**, **Watch Later layout**, **Liked videos layout**, and **Liked music layout**. Each offers Poster, Chips, or Table.

### Poster (default)

Cards.

- **Channels.md**: *Ambient* cards show the channel banner as a blurred backdrop, with the avatar, name, and count chips over it.
- **Playlist notes, Watch Later.md, and the two liked notes**: *Cinema* cards show a 16:9 thumbnail with a labelled **Added** date pill in a corner, the upload date beside the channel name, and the title and channel over a gradient. A play button appears on hover. A video with no thumbnail shows the title's first letter.

### Chips

One row per entry.

- **Channels.md**: *Split* rows show the avatar and name on the left, and the counts and `subscribed since` date in a tinted pane on the right.
- **Video lists**: *Ticket* rows show the thumbnail, a two-line title, the channel and its avatar, the upload date, and the added date on a tear-off stub.

### Table

A dense grid.

- **Channels.md**: *Cover* rows show a cropped banner with the avatar over it, the handle, counts, and a Tracked column with subscribe, first seen, and last seen dates. The channel ID is shortened to a prefix, and hovering shows the full value.
- **Video lists**: *Ledger* rows show thumbnail, title, channel, upload date, and date added.

Layouts are saved per note type. Poster is the default everywhere. An old **Cards** or **Mixed** choice loads as Poster.

## Toolbar

Every view has a toolbar:

- **Search** filters entries as you type. The field box beside it sets what it searches: all fields, or a single field such as name, handle, ID, country, or status for channels, and title, channel, added date, or published date for videos. The placeholder names the field. The count sits inside the search box. It shows `10 / 76` and expands to `Showing 10 of 76 channels` on hover.
- **Layout control** (Poster, Chips, Table) switches the view immediately, with no sync. It writes the same per-note-type setting as the Notes dropdowns, so every open view of that type follows it.
- **Shorts control** (All, Videos, Shorts) appears in the video views once the note carries a `short` field. It filters the rows, the search count, and the paging immediately, and writes **Shorts in views** under **Views in notes**, so the dashboard feed and every open video view follow with no sync. **All** is the default, so nothing is hidden until you choose otherwise. It stays hidden on Channels.md and on a note where **Identify Shorts** has not classified anything yet.
- **Removed control** (All, Live, Removed) appears in the video views once the note carries a `removed` bullet, which a playlist in **Keep** mode writes. **Live** is the default and hides removed videos, **All** shows them beside the live ones, and **Removed** shows only them. It filters the rows, the search count, and the paging immediately, and writes **Removed in views** under **Views in notes**, so every open video view follows with no sync. It stays hidden on Channels.md, on a note in **Count only** mode, and on a note whose removed entries were all purged.
- **Sort order** under **Views in notes** sets the order by date: **Newest first** (default) or **Oldest first**. Entries without a date go last. This setting is read at render time.
- **Refresh entries** (icon only) re-reads the note's bullets, for when you edit them by hand. A sync, a settings change, or a hand edit repaints the view automatically, so the button is only a fallback.
- A count such as `Showing 10 of 412 channels`, or `Found 3 of 412 channels` while searching.

## Paging

Each view paints one page of entries and puts the rest behind a **Show more** button. The page holds 10 entries by default. Change it with **Items per page**, and it takes effect on the next render.

## Behavior

The views read the note's own list entries with the plugin's native parser, so they always match the bullets beneath them. Removed bullets stay in the note as backup; the **Removed** control hides them by default, and a purged entry is never drawn because it is no longer in the note.

Dates that are journal links stay clickable in the views: the Cinema pill, Ticket stub, Ledger Added column, Split `subscribed since` date, and Cover rows Tracked dates all open that note.

The views are styled by the plugin's own `styles.css`, so there is no per-vault stylesheet to write or maintain. A view repaints after every sync, after a view-affecting settings change, and when its note or companion is edited.

Zero API quota cost. Nothing is fetched when a note opens.

## Upgrading from 0.4.0

The first launch after the update rewrites the generated notes onto the native blocks, with no API calls and no quota. It also removes the old generated `.js` and `.css` files and drops the retired **Script folder** and **Styles folder** settings. If the vault has no sync state, the backup is incomplete, or the output folder is unset, the note rewrite waits for the next launch.

See [Upgrading](Upgrading) for the full migration behavior.

## Related pages

- [What gets written](What-gets-written)
- [Dashboard](Dashboard)
- [Images in notes](Images-in-notes)
- [Settings](Settings)
