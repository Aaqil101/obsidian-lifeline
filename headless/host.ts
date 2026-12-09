/**
 * Builds the object `src/sync.ts` expects (`LifelinePlugin` at the type level)
 * from the filesystem vault, the plugin's own `data.json`, and the runner's
 * credentials.
 *
 * Exactly one cast crosses this boundary. `src/sync.ts` was written against
 * the plugin class, and widening it to explicit `SyncHost`/`VaultLike`
 * interfaces is a separate refactor; the runner keeps the cast in one place
 * and the build type-checks every module it imports.
 */
import { nodeFs, nodePath } from '../src/nodeRuntime';
import type { DataAdapter } from 'obsidian';
import {
	DEFAULT_SETTINGS,
	normalizeRemovedMode,
	normalizeRemovedOverrides,
	normalizeStoredLayouts,
	normalizeSyncIntervalMinutes,
	type LifelineSettings,
} from '../src/settings/types';
import { normalizeNoteChunkSize } from '../src/markdown';
import { normalizeDashboardMode } from '../src/dashboard/mode';
import { migratePurgedFlags, pruneReturnedVideos, type PurgedState } from '../src/purgedState';
import { StateStore } from '../src/stateStore';
import { runSync, type SyncRunOptions } from '../src/sync';
import type { SyncRunResult, SyncState } from '../src/types';
import type LifelinePlugin from '../src/main';
import { writeFileAtomic } from './atomic';
import { ConfigError, configDirName, resolvePluginDir, type RunnerConfig } from './config';
import { FsVault, TFile } from './fsVault';
import { RunnerAuth } from './runnerAuth';

export interface PluginManifest {
	id: string;
	version: string;
}

export function readPluginManifest(pluginDir: string): PluginManifest {
	const file = nodePath.join(pluginDir, 'manifest.json');
	if (!nodeFs.existsSync(file)) {
		throw new ConfigError(`No manifest.json in ${pluginDir}. Is the Lifeline plugin installed there?`);
	}
	let raw: unknown;
	try {
		raw = JSON.parse(nodeFs.readFileSync(file, 'utf8'));
	} catch {
		throw new ConfigError(`Could not read ${file}.`);
	}
	const record = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
	const id = typeof record.id === 'string' ? record.id : '';
	const version = typeof record.version === 'string' ? record.version : '';
	if (id !== 'lifeline' || !version) {
		throw new ConfigError(`${file} is not a Lifeline manifest.`);
	}
	return { id, version };
}

/** Plugin settings from data.json, with defaults and the pure normalizers. */
export function loadRunnerSettings(pluginDir: string): LifelineSettings {
	const file = nodePath.join(pluginDir, 'data.json');
	if (!nodeFs.existsSync(file)) {
		throw new ConfigError(
			`No data.json in ${pluginDir}. Open Obsidian, configure Lifeline, then run this again.`,
		);
	}
	let raw: Partial<LifelineSettings>;
	try {
		raw = JSON.parse(nodeFs.readFileSync(file, 'utf8')) as Partial<LifelineSettings>;
	} catch {
		throw new ConfigError(`Could not read ${file}. Fix it in Obsidian or restore a backup.`);
	}
	const settings: LifelineSettings = { ...DEFAULT_SETTINGS, ...raw };
	settings.channelsFields = {
		...DEFAULT_SETTINGS.channelsFields,
		...(raw.channelsFields ?? {}),
	};
	settings.videoFields = {
		...DEFAULT_SETTINGS.videoFields,
		...(raw.videoFields ?? {}),
	};
	settings.dashboardSections = {
		...DEFAULT_SETTINGS.dashboardSections,
		...(raw.dashboardSections ?? {}),
	};
	const layouts = normalizeStoredLayouts(settings.noteLayouts);
	if (layouts) settings.noteLayouts = layouts;
	settings.removedVideosMode = normalizeRemovedMode(settings.removedVideosMode);
	settings.removedVideoOverrides = normalizeRemovedOverrides(settings.removedVideoOverrides);
	settings.noteChunkSize = normalizeNoteChunkSize(settings.noteChunkSize);
	settings.syncIntervalMinutes = normalizeSyncIntervalMinutes(settings.syncIntervalMinutes);
	settings.dashboardMode = normalizeDashboardMode(settings.dashboardMode);
	return settings;
}

/** Put an absolute path inside the vault, or fail loudly. */
export function toVaultRelative(vault: FsVault, absolute: string): string {
	const relative = nodePath.relative(vault.root, absolute);
	if (!relative || relative.startsWith('..') || nodePath.isAbsolute(relative)) {
		throw new ConfigError(`The plugin folder must be inside the vault: ${absolute}`);
	}
	return relative.split(nodePath.sep).join('/');
}

/** The part of state a due check needs, without loading the full archive. */
export function readLastSuccessAt(pluginDir: string): number | null {
	const file = nodePath.join(pluginDir, 'state', 'runtime.json');
	if (!nodeFs.existsSync(file)) return null;
	try {
		const raw: unknown = JSON.parse(nodeFs.readFileSync(file, 'utf8'));
		if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
		const value = (raw as Record<string, unknown>).lastSuccessAt;
		return typeof value === 'number' && Number.isFinite(value) ? value : null;
	} catch {
		// A corrupt runtime file falls through to the full load, which reports
		// it and makes its own copy.
		return null;
	}
}

export interface RunnerHost {
	settings: LifelineSettings;
	state: SyncState;
	purgedState: PurgedState;
	stateLoadError: string | null;
	stateStore: StateStore;
	auth: RunnerAuth;
	syncing: boolean;
	version: string;
	pluginDir: string;
	app: {
		vault: FsVault;
		fileManager: { trashFile(file: TFile): Promise<void> };
	};
	syncNow(options?: SyncRunOptions): Promise<SyncRunResult>;
	saveSettings(): Promise<void>;
	savePlaylists(): Promise<void>;
	saveAll(): Promise<void>;
	savePurgedState(): Promise<void>;
	reloadPurgedState(): Promise<void>;
	notifyViewsChanged(): void;
	setSyncingIndicator(): void;
	updateStatusBar(): void;
	syncLogPath(): string;
}

export async function buildRunnerHost(
	config: RunnerConfig,
	version: string,
): Promise<RunnerHost> {
	const pluginDirAbs = resolvePluginDir(config);
	const manifest = readPluginManifest(pluginDirAbs);
	if (manifest.version !== version) {
		throw new ConfigError(
			`Runner version ${version} does not match plugin ${manifest.version}. Run "npm run build:cli" to rebuild it.`,
		);
	}
	const settings = loadRunnerSettings(pluginDirAbs);
	const vault = new FsVault(config.vaultPath, configDirName(pluginDirAbs));
	const pluginDirRel = toVaultRelative(vault, pluginDirAbs);
	const stateStore = new StateStore(vault.adapter as unknown as DataAdapter, pluginDirRel);
	const loaded = await stateStore.load();
	const purgedState = loaded.purged;
	const state = loaded.state;

	// Same one-time cleanup the plugin runs on load: older builds kept purged
	// records inside the live playlists.
	const migrated = migratePurgedFlags(purgedState, state);
	const pruned = pruneReturnedVideos(purgedState, state);
	if (migrated) await stateStore.savePlaylists(state);
	if (migrated || pruned) {
		try {
			await stateStore.savePurged(purgedState);
		} catch (err) {
			console.error('Lifeline: could not write state/purged.json', err);
		}
	}

	const auth = new RunnerAuth(config.clientId);
	const syncLogPath = `${pluginDirRel}/sync-log.json`;

	const host: RunnerHost = {
		settings,
		state,
		purgedState,
		stateLoadError: loaded.warning,
		stateStore,
		auth,
		syncing: false,
		version,
		pluginDir: pluginDirAbs,
		app: {
			vault,
			fileManager: {
				// Obsidian's trash can be a deletion or a move to .trash; the
				// runner has no UI to ask, so a generated companion file is
				// removed outright.
				async trashFile(file: TFile): Promise<void> {
					nodeFs.rmSync(file.fsPath, { force: true });
				},
			},
		},
		syncNow(options?: SyncRunOptions): Promise<SyncRunResult> {
			return runSync(host as unknown as LifelinePlugin, options);
		},
		async saveSettings(): Promise<void> {
			// Match Obsidian's `saveData` layout exactly: two spaces and no
			// trailing newline. Tab indentation here made every runner write
			// show up as a whole-file diff in a vault that tracks data.json.
			writeFileAtomic(nodePath.join(pluginDirAbs, 'data.json'), JSON.stringify(settings, null, 2));
		},
		async savePlaylists(): Promise<void> {
			await stateStore.savePlaylists(state);
		},
		async saveAll(): Promise<void> {
			await stateStore.saveAll(state);
		},
		async savePurgedState(): Promise<void> {
			await stateStore.savePurged(purgedState);
		},
		async reloadPurgedState(): Promise<void> {
			host.purgedState = await stateStore.loadPurged();
		},
		notifyViewsChanged(): void {},
		setSyncingIndicator(): void {},
		updateStatusBar(): void {},
		syncLogPath(): string {
			return syncLogPath;
		},
	};
	return host;
}
