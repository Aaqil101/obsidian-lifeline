/**
 * One-time upgrade from the DataviewJS note views.
 *
 * The old install wrote `dv.view()` blocks into the generated notes and kept
 * the scripts and stylesheets in two configurable folders. The plugin now draws
 * the views and dashboard itself, so this migration:
 *
 * - rewrites `Dashboard.md` and, while Views in notes is on, `Channels.md` and
 *   every tracked playlist, Watch Later, and enabled liked note from current
 *   state, with no API calls and no quota;
 * - removes the retired generated files from the old Script and Styles
 *   folders;
 * - drops the retired folder keys from `data.json` once the sweep is clean.
 *
 * The rewrite is guarded by `settings.formatVersion`, so it runs once. The
 * sweep is retried on later launches while its keys remain. A user with no
 * sync state, an incomplete backup, or unset folders gets no destructive note
 * rewrite.
 */
import { Notice, normalizePath, type Vault } from 'obsidian';
import { dashboardIncludesNote } from './dashboard/mode';
import { outputPaths } from './markdown';
import type LifelinePlugin from './main';
import {
	rewriteChannelsNote,
	rewritePlaylistNotes,
	unsetFolders,
	writeDashboardNote,
	writeDashboardPlaceholderNote,
} from './sync';

/** Bumped when the generated note format changes again. */
const CURRENT_FORMAT_VERSION = 1;

/** Scripts the retired builds wrote into the Script folder. */
const LEGACY_SCRIPTS = [
	'lifeline-dashboard.js',
	'lifeline-channels.js',
	'lifeline-playlists.js',
	'lifeline-watchlater.js',
	'lifeline-liked.js',
	'lifeline-liked-music.js',
	'lifeline-noteviews.js',
	'lifeline-tables.js',
] as const;

/** Stylesheets the retired builds wrote into the Styles folder. */
const LEGACY_STYLES = [
	'lifeline-dashboard.css',
	'lifeline-channels.css',
	'lifeline-playlists.css',
	'lifeline-watchlater.css',
	'lifeline-liked.css',
	'lifeline-liked-music.css',
	'lifeline-views.css',
] as const;

const LEGACY_KEYS = [
	'dashboardScriptsFolder',
	'dashboardScriptsFolderWritten',
	'stylesFolder',
	'stylesFolderWritten',
] as const;

type LegacySettings = Record<string, unknown>;

export async function runLegacyMigration(plugin: LifelinePlugin): Promise<void> {
	const legacy = plugin.settings as unknown as LegacySettings;
	let settingsChanged = false;

	// Sweep first, and keep the folder keys if any removal fails so the next
	// launch can retry it. This is independent of the note-format guard.
	const scriptFolder = legacyFolder(legacy.dashboardScriptsFolder);
	const stylesFolder = legacyFolder(legacy.stylesFolder);
	const hadLegacyKeys = LEGACY_KEYS.some((key) => key in legacy);
	if (scriptFolder !== null || stylesFolder !== null) {
		const errors: string[] = [];
		if (scriptFolder !== null) {
			await sweepFolder(plugin.app.vault, scriptFolder, LEGACY_SCRIPTS, errors);
		}
		if (stylesFolder !== null) {
			await sweepFolder(plugin.app.vault, stylesFolder, LEGACY_STYLES, errors);
		}
		if (errors.length === 0) {
			for (const key of LEGACY_KEYS) delete legacy[key];
			settingsChanged = true;
		} else {
			console.warn('Lifeline: could not remove every retired generated file', errors);
		}
	} else if (hadLegacyKeys) {
		// No old folder to sweep, but the retired bookkeeping keys are still in
		// data.json. Drop them so the file matches the current shape.
		for (const key of LEGACY_KEYS) delete legacy[key];
		settingsChanged = true;
	}

	if (settingsChanged) await plugin.saveSettings();

	if (plugin.settings.formatVersion >= CURRENT_FORMAT_VERSION) return;

	const rewritten = await rewriteLegacyNotes(plugin);
	if (!rewritten) {
		new Notice('Lifeline: the note migration will retry on the next launch.', 10000);
		return;
	}
	plugin.settings.formatVersion = CURRENT_FORMAT_VERSION;
	await plugin.saveSettings();
	plugin.notifyViewsChanged();
}

/** Rewrite the notes the old build generated with DataviewJS blocks. */
async function rewriteLegacyNotes(plugin: LifelinePlugin): Promise<boolean> {
	if (plugin.stateLoadError) {
		console.warn('Lifeline: note migration skipped because the state backup is incomplete');
		return false;
	}
	const unset = unsetFolders(plugin.settings);
	if (unset.length > 0) {
		console.warn(`Lifeline: note migration skipped until these folders are set: ${unset.join(', ')}`);
		return false;
	}
	if (!hasSyncState(plugin)) return true;

	const settings = plugin.settings;
	const paths = outputPaths(settings.outputFolder, settings.imagesFolder);
	const errors: string[] = [];
	if (settings.noteViews) {
		try {
			await rewriteChannelsNote(plugin);
		} catch (err) {
			errors.push(`Channels.md: ${describeError(err)}`);
		}
		try {
			const result = await rewritePlaylistNotes(plugin);
			for (const error of result.errors) {
				errors.push(`${error.resource}: ${error.message}`);
			}
		} catch (err) {
			errors.push(`playlist notes: ${describeError(err)}`);
		}
	}
	try {
		if (dashboardIncludesNote(settings.dashboardMode)) {
			await writeDashboardNote(plugin);
		} else {
			await writeDashboardPlaceholderNote(
				plugin.app.vault,
				paths.dashboard,
				settings.dashboardMode === 'tab' ? 'tab' : 'off',
			);
		}
	} catch (err) {
		errors.push(`Dashboard.md: ${describeError(err)}`);
	}
	if (errors.length > 0) {
		console.warn('Lifeline: note migration finished with errors', errors);
		return false;
	}
	return true;
}

function hasSyncState(plugin: LifelinePlugin): boolean {
	return (
		Object.keys(plugin.state.channels).length > 0 ||
		Object.keys(plugin.state.playlists).length > 0
	);
}

/**
 * Trim a retired folder setting. `null` means unset (skip), while `''` means
 * the vault root, where the old helpers put generated files when the user
 * picked the root explicitly.
 */
function legacyFolder(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	if (!trimmed) return null;
	const stripped = trimmed.replace(/^\/+|\/+$/g, '');
	return stripped ? normalizePath(stripped) : '';
}

function assetPath(folder: string, name: string): string {
	return folder ? `${folder}/${name}` : name;
}

async function sweepFolder(
	vault: Vault,
	folder: string,
	names: readonly string[],
	errors: string[],
): Promise<void> {
	for (const name of names) {
		const path = assetPath(folder, name);
		try {
			if (!(await vault.adapter.exists(path))) continue;
			await vault.adapter.remove(path);
		} catch (err) {
			errors.push(`${path}: ${describeError(err)}`);
		}
	}
}

function describeError(err: unknown): string {
	return err instanceof Error ? err.message : String(err);
}
