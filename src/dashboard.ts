/**
 * Dashboard note (Dashboard.md): the note body is one native
 * ```lifeline-dashboard``` fence. The plugin renders it from state through
 * `dashboard/block.ts`; no DataviewJS and no generated script file.
 *
 * The note still carries its state-derived frontmatter counts, so Dataview
 * queries over `type: lifeline-dashboard` keep working. Nothing here touches
 * the vault: sync.ts owns the file writes.
 *
 * `isDataviewEnabled` remains for the opt-in note views, which are still
 * DataviewJS until their own native migration lands.
 */
import type { App } from 'obsidian';
import { formatDateTime, yamlString } from './markdown';
import type { SyncState, SyncStatus } from './types';

/** Community plugin id that powers the note views (not the dashboard). */
const DATAVIEW_PLUGIN_ID = 'dataview';

/** Shown when a note view is requested without Dataview enabled. */
export const DATAVIEW_REQUIRED_NOTICE =
	'The note views need the community Dataview plugin. Install and enable it (Settings → Community plugins), then try again.';

interface PluginHost {
	enabledPlugins?: ReadonlySet<string> | Record<string, boolean | undefined>;
	plugins?: Record<string, unknown>;
}

/**
 * Whether the community Dataview plugin is enabled. Obsidian has no public
 * API for this, so probe the plugin host with a narrow structural type (no
 * `any`), handling both Set- and record-shaped `enabledPlugins` and falling
 * back to a loaded plugin instance.
 */
export function isDataviewEnabled(app: App): boolean {
	const host = (app as unknown as { plugins?: PluginHost }).plugins;
	const enabled = host?.enabledPlugins;
	if (enabled) {
		const asSet = enabled as ReadonlySet<string>;
		// Set-like shape (`has`), else record-shaped (`[id]`).
		if (typeof asSet.has === 'function') return asSet.has(DATAVIEW_PLUGIN_ID);
		return Boolean((enabled as Record<string, boolean | undefined>)[DATAVIEW_PLUGIN_ID]);
	}
	return Boolean(host?.plugins?.[DATAVIEW_PLUGIN_ID]);
}

export interface DashboardContext {
	trackedIds: Set<string>;
	/** When this note is rendered (frontmatter `last_synced`). */
	syncedAt: Date;
	/** Status of the sync this note reflects; null before the first sync. */
	status: SyncStatus | null;
	/** Entries in state/purged.json across the tracked playlists. They have no
	 *  bullet, but they still count toward `video_count` until the archive is
	 *  cleared. */
	archivedVideoCount?: number;
}

/**
 * Replacement for Dashboard.md when the Dashboard mode is Off: the native
 * block is gone, and a callout says where to turn it back on.
 */
export function renderDisabledDashboardNote(): string {
	return [
		'---',
		'type: lifeline-dashboard',
		'---',
		'',
		'# YouTube dashboard',
		'',
		'> [!info] Dashboard is off',
		'> Choose **Note**, **Tab**, or **Both** under **Settings → Lifeline → Dashboard** to use it again.',
		'',
	].join('\n');
}

/**
 * Replacement for Dashboard.md when the Dashboard mode is Tab only. The live
 * dashboard moved to a workspace tab, and this note becomes a short pointer so
 * an old live note does not linger as stale data.
 */
export function renderDashboardTabOnlyNote(): string {
	return [
		'---',
		'type: lifeline-dashboard',
		'---',
		'',
		'# YouTube dashboard',
		'',
		'> [!info] Dashboard is a workspace tab',
		'> This note is no longer updated. Open the dashboard from the ribbon icon or run **Lifeline: Open dashboard**.',
		'',
	].join('\n');
}

/**
 * The note itself: frontmatter (state-derived counts) and one native block.
 * The block's hero draws the title and every panel draws its own heading, so no
 * H1 or section headings are written here.
 */
export function renderDashboardNote(state: SyncState, ctx: DashboardContext): string {
	const channels = Object.entries(state.channels);
	const playlists = Object.entries(state.playlists)
		.filter(([id]) => ctx.trackedIds.has(id))
		.sort(([, a], [, b]) => a.title.localeCompare(b.title));
	const videoCount =
		playlists.reduce((sum, [, record]) => sum + Object.keys(record.videos).length, 0) +
		Math.max(0, Math.floor(ctx.archivedVideoCount ?? 0));

	const lines: string[] = ['---', 'type: lifeline-dashboard'];
	if (ctx.status !== null) lines.push(`last_synced: ${yamlString(formatDateTime(ctx.syncedAt))}`);
	lines.push(
		`channel_count: ${channels.length}`,
		`playlist_count: ${playlists.length}`,
		`video_count: ${videoCount}`,
		'---',
		'',
	);
	// The block is empty by design: every setting it needs is read live by the
	// plugin, so changing a section, limit, or hero never rewrites the note.
	lines.push('```lifeline-dashboard', '```', '');
	return lines.join('\n');
}
