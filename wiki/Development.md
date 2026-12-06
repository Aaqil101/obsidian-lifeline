## Commands

```bash
npm install
npm run dev      # esbuild watch mode
npm run build    # type-check and production bundle
npm run lint     # eslint with the obsidianmd plugin rules
npm run check    # verify manifest fundingUrl matches src/constants.ts
npm run deploy   # build, then copy artifacts into <GITHUB_DIR>/Obsidian/Zettelkasten/.obsidian/plugins/lifeline
```

`GITHUB_DIR` is your GitHub root. The deploy script derives the vault path from it. Deploy writes into a vault, so run it yourself when you want to test in Obsidian.

Do not commit `node_modules/`, `main.js`, or other generated files. Release artifacts belong on the GitHub release.

## Source Layout

- `src/main.ts`: plugin lifecycle, commands, ribbon, status bar, persistence, and the dashboard and note-view registrations.
- `src/autoSync.ts`: the automatic sync loop, its one minute poll, and failure backoff.
- `src/constants.ts`: shared repository, issue, release, sponsor, and security links.
- `src/auth.ts`: OAuth loopback flow and keychain secrets.
- `src/youtubeApi.ts`: quota-aware YouTube Data API client.
- `src/sync.ts`: sync orchestration, state diffing, vault writes, and image downloads.
- `src/migration.ts`: one-time upgrade from the DataviewJS notes.
- `src/syncLog.ts`: the sync log.
- `src/markdown.ts`: note renderers, image fields, journal links, output paths, and long-note chunking.
- `src/blurredThumbnails.ts`: parsing for the blurred-thumbnail list.
- `src/shorts.ts`: Shorts detection.
- `src/purgedState.ts`: the removed-video archive.
- `src/stateStore.ts`: the `state/` folder persistence.
- `src/systemPlaylists.ts`: the LL/LM system-list table shared by routing, fetching, and settings.
- `src/collector.ts`, `src/playlistIds.ts`, `src/webviewCompat.ts`: saved-playlist collection.
- `src/dashboard.ts` and `src/dashboard/`: The native `Dashboard.md` note, its mode, model, renderer, block, and view.
- `src/views/`: the native note views. `kind.ts` holds the five fences and paging bounds, `parse.ts` reads the bullets, `model.ts` turns them into sortable rows, `render.ts` draws the layouts and toolbar, and `block.ts` registers one view per fence and repaints it.
- `src/settings/`: the settings tab. `index.ts` declares the six groups. Each group and subpage is in its own file. `types.ts` holds the settings shape, and `ui.ts` the shared builders.
- `src/support/`: the support modal and the one-time prompt after an update.
- `src/ui/syncLogModal.ts`: the sync-log viewer.
- `src/ui/confirmModal.ts`: the confirm dialog for destructive settings actions.
- `src/json.ts`: type-safe JSON helpers.

## State and Settings

- Settings live in `data.json` in the plugin folder.
- Sync state lives in the `state/` folder, one file per concern.
- `sync-log.json` holds the most recent 200 runs.
- None of these files holds secrets. OAuth values live in the system keychain.

Older installs are migrated from `state.json` and `state_purged.json` on first launch. A corrupt state file is copied to `<name>.corrupt-<timestamp>` before Lifeline continues with defaults.

If `state/runtime.json` exists but `state/playlists.json` is missing, sync pauses instead of replacing the backup with an empty one. Restore the file, or delete `state/runtime.json` and reload Obsidian.

## Releases

1. Bump `version` in `manifest.json` and add the matching entry to `versions.json`.
2. Run `npm run build`, `npm run lint`, and `npm run check`.
3. Create a GitHub release whose tag exactly matches the manifest version, with no `v` prefix.
4. Attach `main.js`, `manifest.json`, and `styles.css` to the release.

## Wiki Source

The Markdown in `wiki/` is the source for the GitHub wiki. A push to `master` that changes `wiki/**` publishes it through `.github/workflows/wiki.yml`. The workflow mirrors the folder into `Aaqil101/obsidian-lifeline.wiki.git` and commits only when something changed.

`wiki/README.md` is repository-only and is excluded from the publish. `_Sidebar.md` and `_Footer.md` are the wiki layout files. Page titles come from the filenames, with hyphens shown as spaces.

Wiki edits made in the GitHub UI are not synced back automatically. Pull them into a local wiki clone, then copy them into `wiki/` if you want the repository source to match. The next publish overwrites UI edits and removes pages that exist only in the wiki.

## Hot Reload

For a faster dev loop, point the [Hot-Reload](https://github.com/pjeby/hot-reload) community plugin at the plugin folder while `npm run dev` runs.

Progress is tracked in [GitHub issues](https://github.com/Aaqil101/obsidian-lifeline/issues).
