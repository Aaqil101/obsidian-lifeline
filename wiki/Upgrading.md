Lifeline upgrades existing vaults in place. The migrations below run once, use no network, and consume no API quota.

## From the DataviewJS builds

The first launch after the update rewrites the generated notes onto the native blocks. It also:

- Removes the old generated `.js` and `.css` files.
- Drops the retired **Script folder** and **Styles folder** settings.
- Leaves the bullet schema, frontmatter, and companion data-note layout unchanged.

The note rewrite waits for the next launch if the vault has no sync state, the backup is incomplete, or the output folder is unset. The migration is safe to retry.

## State Folder Migration

Older installs kept `state.json` and `state_purged.json` next to the plugin. On first launch, Lifeline moves that data into the `state/` folder:

- `state/channels.json`
- `state/playlists.json`
- `state/faces.json`
- `state/runtime.json`
- `state/purged.json`

The old files are renamed to `state.json.migrated-<timestamp>` and `state_purged.json.migrated-<timestamp>`. `state/runtime.json` is written last as the commit marker, so an interrupted migration does not look complete.

The `state/` folder holds sync state only. It never holds secrets.

## Sync Interval Units

The automatic-sync interval is stored in minutes now. An old **Sync interval (hours)** value loads as minutes, so 1 hour becomes 60 minutes, and the old key is removed from `data.json`. An existing value keeps its cadence through the conversion; a fresh install defaults to 360 minutes (6 hours).

## Dashboard Changes

- The old `dashboardNote` boolean became the **Dashboard location** setting: on becomes **Note**, off becomes **Off**.
- The retired **Both** mode maps to **Note**, so an existing `Dashboard.md` keeps its content instead of turning into a pointer note.
- The native dashboard no longer needs Dataview, A script folder, or a styles folder.

See [Dashboard](Dashboard).

## Layout Changes

Layouts are stored per note type. The old global layout became one slot per note type.

- **Cards** and **Mixed** load as **Poster**.
- A missing or unknown layout value falls back to that note type's default.
- An old layout changed in a note toolbar and the matching Notes dropdown are the same setting, not two.

See [Views in notes](Views-in-notes).

## Video Metadata Refill

New video facts are filled in once per video through a metadata version sentinel in `state/playlists.json`. This covers duration, Shorts classification, region blocks, and live or upcoming state.

The **Video bullet fields** defaults are on, so an existing vault rewrites its playlist notes once on the next sync to add the facts. Turning a field off strips only that field on the next sync.

## Removed-Video Archive

Older `purged: true` records are moved out of the live playlist records and into `state/purged.json` once. The archive is a disposable history: **Clear archive** forgets those entries and drops their counts on the next rewrite.

See [Playlists](Playlists).

## If an Upgrade Does Not Finish

- If the note rewrite waits, confirm the output folder is set and the sync state exists, then reload Obsidian.
- If `state/runtime.json` exists but `state/playlists.json` is missing, restore the file or delete `state/runtime.json` and reload.
- A corrupt state file is copied to `<name>.corrupt-<timestamp>` before Lifeline continues with defaults.

More fixes are on [Troubleshooting](Troubleshooting).
