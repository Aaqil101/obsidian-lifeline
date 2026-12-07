/**
 * Lifeline plugin entry point. Lifecycle only: load settings/state, wire
 * commands, ribbon, status bar, and the automatic-sync poll. All feature
 * logic lives in the other modules (auth, youtubeApi, markdown, sync).
 */
import { Notice, Plugin, TFile, normalizePath } from 'obsidian';
import { AuthManager } from './auth';
import { DashboardBlock } from './dashboard/block';
import { dashboardIncludesNote, normalizeDashboardMode } from './dashboard/mode';
import { registerDashboardView } from './dashboard/view';
import { NoteViewBlock } from './views/block';
import { NOTE_VIEW_FENCES, NOTE_VIEW_KINDS } from './views/kind';
import { VIEWS_CHANGED } from './views/events';
import { formatTime, normalizeNoteChunkSize } from './markdown';
import { SyncLogModal } from './ui/syncLogModal';
import { registerNoteChunkStyle } from './noteChunkStyle';
import { readSyncLog, removeLegacySyncLog } from './syncLog';
import { registerSupportPrompt } from './support/prompt';
import { openSupportModal } from './support/updateModal';
import { adoptCatalog, mergeCatalog, runSync, writeDashboardNote, type SyncRunOptions } from './sync';
import { runLegacyMigration } from './migration';
import { registerAutoSync } from './autoSync';
import { clearPluginSyncLock } from './syncLock';
import { exportRunnerClient } from './runnerExport';
import { listOwnedPlaylists, listPlaylistsByIds, listSubscriptions, QuotaTracker } from './youtubeApi';
import { isSystemPlaylistId } from './systemPlaylists';
import {
	DEFAULT_SETTINGS,
	LifelineSettingTab,
	expandLegacyLayout,
	normalizeRemovedMode,
	normalizeRemovedOverrides,
	normalizeStoredLayouts,
	normalizeSyncIntervalMinutes,
	type LifelineSettings,
} from './settings';
import { SyncError, type SyncRunResult, type SyncState } from './types';
import { migratePurgedFlags, pruneReturnedVideos, type PurgedState } from './purgedState';
import { StateStore } from './stateStore';

export default class LifelinePlugin extends Plugin {
	settings!: LifelineSettings;
	state!: SyncState;
	/** Purged-video archive (state/purged.json), kept out of the live backup. */
	purgedState!: PurgedState;
	/** Set when the backup is incomplete; sync refuses to overwrite it. */
	stateLoadError: string | null = null;
	stateStore!: StateStore;
	auth!: AuthManager;
	/** True while a sync owns the state; suppresses view repaints mid-run. */
	syncing = false;
	private statusBarItem!: HTMLElement;
	private viewsNotifyTimer: number | null = null;

	async onload(): Promise<void> {
		const loaded = (await this.loadData()) as Partial<LifelineSettings> | null;
		// Pre-rename key: "noteTables" became "noteViews" when the feature grew
		// layouts. Copy it across so an existing opt-in survives, then drop the
		// stale key so it does not round-trip back into data.json.
		const legacy = loaded as { noteTables?: boolean } | null;
		const hadLegacyTables = legacy?.noteTables !== undefined;
		if (hadLegacyTables && legacy && loaded && loaded.noteViews === undefined) {
			loaded.noteViews = legacy.noteTables;
		}
		if (legacy) delete legacy.noteTables;
		// One `noteLayout` for all three notes became one per note type, so the
		// old value is expanded rather than dropped. Any value the dropdowns no
		// longer offer (mixed, cards, anything unrecognized) expands to the
		// defaults, which are poster for every kind, so the stale key never
		// reaches a renderer. The key is purged here rather than waiting for
		// some later settings change to happen to write it out.
		const staleLayout = loaded as { noteLayout?: unknown } | null;
		const hadStaleLayout = staleLayout?.noteLayout !== undefined;
		const expandedLayout = hadStaleLayout ? expandLegacyLayout(staleLayout?.noteLayout) : null;
		if (staleLayout) delete staleLayout.noteLayout;
		if (expandedLayout && loaded && loaded.noteLayouts === undefined) loaded.noteLayouts = expandedLayout;
		// A boolean "Dashboard note" toggle became one Dashboard mode. Preserve
		// the old opt-in as Note, and drop the stale key so it cannot round-trip
		// back into data.json. A stored mode wins if both keys somehow exist.
		const legacyDashboard = loaded as {
			dashboardNote?: boolean;
			dashboardMode?: unknown;
		} | null;
		const hadLegacyDashboardNote = legacyDashboard?.dashboardNote !== undefined;
		if (
			hadLegacyDashboardNote &&
			legacyDashboard &&
			loaded &&
			legacyDashboard.dashboardMode === undefined
		) {
			loaded.dashboardMode = legacyDashboard.dashboardNote ? 'note' : 'off';
		}
		if (legacyDashboard) delete legacyDashboard.dashboardNote;
		// The auto-sync interval was stored in hours. The poll works in
		// minutes, so an existing hours value is converted once (1 hour becomes
		// 60 minutes), and the stale key is dropped rather than waiting for a
		// later settings change to write it out.
		const legacyInterval = loaded as { syncIntervalHours?: unknown } | null;
		const legacyIntervalHours = legacyInterval?.syncIntervalHours;
		const hadLegacyIntervalHours = typeof legacyIntervalHours === 'number';
		if (
			hadLegacyIntervalHours &&
			loaded &&
			loaded.syncIntervalMinutes === undefined
		) {
			loaded.syncIntervalMinutes = legacyIntervalHours * 60;
		}
		if (legacyInterval) delete legacyInterval.syncIntervalHours;
		this.settings = Object.assign({}, DEFAULT_SETTINGS, loaded);
		// A hand-edited or retired dashboard mode falls back to Off. A valid
		// stored value writes nothing on an ordinary load.
		const storedDashboardMode = this.settings.dashboardMode;
		this.settings.dashboardMode = normalizeDashboardMode(storedDashboardMode);
		const dashboardModeChanged = this.settings.dashboardMode !== storedDashboardMode;
		// The retired cards layout is the poster card's forerunner, so a stored
		// `cards` is rewritten to poster once here instead of only at render
		// time: the settings rows and the generated scripts then never see a
		// value no dropdown offers. Null means every stored value was already
		// valid, so an ordinary startup still writes nothing.
		const normalizedLayouts = normalizeStoredLayouts(this.settings.noteLayouts);
		if (normalizedLayouts) this.settings.noteLayouts = normalizedLayouts;
		// Per-key merge so field toggles added later still get their defaults.
		this.settings.channelsFields = {
			...DEFAULT_SETTINGS.channelsFields,
			...(loaded?.channelsFields ?? {}),
		};
		this.settings.videoFields = {
			...DEFAULT_SETTINGS.videoFields,
			...(loaded?.videoFields ?? {}),
		};
		this.settings.dashboardSections = {
			...DEFAULT_SETTINGS.dashboardSections,
			...(loaded?.dashboardSections ?? {}),
		};
		// Removed-video modes: an unknown stored value falls back to the
		// default, and override keys that are not real modes are dropped. Both
		// are new keys, so an ordinary load writes nothing.
		const storedRemovedMode = this.settings.removedVideosMode;
		const storedRemovedOverrides = this.settings.removedVideoOverrides;
		this.settings.removedVideosMode = normalizeRemovedMode(storedRemovedMode);
		this.settings.removedVideoOverrides = normalizeRemovedOverrides(storedRemovedOverrides);
		const removedSettingsChanged =
			this.settings.removedVideosMode !== storedRemovedMode ||
			Object.keys(this.settings.removedVideoOverrides).length !==
				Object.keys(storedRemovedOverrides ?? {}).length ||
			Object.entries(this.settings.removedVideoOverrides).some(
				([id, mode]) => storedRemovedOverrides?.[id] !== mode,
			);
		// Long-note chunking: 0 turns it off, otherwise the value is clamped to
		// the typed range. Anything non-numeric falls back to the default. A
		// valid stored value writes nothing on an ordinary load.
		const storedChunkSize = this.settings.noteChunkSize;
		this.settings.noteChunkSize = normalizeNoteChunkSize(storedChunkSize);
		const chunkSizeChanged = this.settings.noteChunkSize !== storedChunkSize;
		// Automatic-sync interval: whole minutes, at least 10. A hand-edited or
		// non-numeric value falls back to the default, so the poll never sees a
		// value it cannot multiply. A valid stored value writes nothing.
		const storedSyncInterval = this.settings.syncIntervalMinutes;
		this.settings.syncIntervalMinutes = normalizeSyncIntervalMinutes(storedSyncInterval);
		const syncIntervalChanged = this.settings.syncIntervalMinutes !== storedSyncInterval;
		// Note-format migration marker: a missing or hand-edited value starts at
		// 0, which lets the legacy-asset migration run once on the next launch.
		const storedFormatVersion = this.settings.formatVersion;
		const parsedFormatVersion =
			typeof storedFormatVersion === 'number' ? storedFormatVersion : Number(storedFormatVersion);
		this.settings.formatVersion = Number.isFinite(parsedFormatVersion)
			? Math.max(0, Math.floor(parsedFormatVersion))
			: 0;
		const formatVersionChanged = this.settings.formatVersion !== storedFormatVersion;
		// Persist the migrations once, and only when a legacy or retired key was
		// actually found. Startup stays read-only on every other load, and the
		// stale noteTables, noteLayout, and dashboardNote keys are purged from
		// data.json instead of waiting for some later settings change to write
		// them out.
		if (
			hadLegacyTables ||
			hadStaleLayout ||
			hadLegacyDashboardNote ||
			hadLegacyIntervalHours ||
			dashboardModeChanged ||
			normalizedLayouts ||
			removedSettingsChanged ||
			chunkSizeChanged ||
			syncIntervalChanged ||
			formatVersionChanged
		) {
			await this.saveSettings();
		}
		this.stateStore = new StateStore(
			this.app.vault.adapter,
			this.manifest.dir ?? `${this.app.vault.configDir}/plugins/lifeline`,
		);
		const loadedState = await this.stateStore.load();
		this.state = loadedState.state;
		this.purgedState = loadedState.purged;
		this.stateLoadError = loadedState.warning;
		// A plugin claim on state/sync.lock cannot be live this early in a
		// fresh load, so it is a leftover from a crash or a reload. Clearing it
		// here keeps a pidless claim from blocking sync until the age cap.
		await clearPluginSyncLock(this.app.vault.adapter, this.stateStore.folder);
		// Earlier builds kept purged records in state.json with a flag. Move
		// them to the archive once, and drop any archive copy that is active
		// again, so a stale duplicate never counts twice.
		const migratedPurged = migratePurgedFlags(this.purgedState, this.state);
		const prunedPurged = pruneReturnedVideos(this.purgedState, this.state);
		if (migratedPurged) await this.savePlaylists();
		if (migratedPurged || prunedPurged) {
			try {
				await this.savePurgedState();
			} catch (err) {
				console.error('Lifeline: could not write state/purged.json', err);
			}
		}
		if (this.stateLoadError) new Notice(this.stateLoadError, 15000);
		// One-time upgrade from the DataviewJS note views: rewrite the generated
		// notes onto the native fences, then remove the retired script and
		// stylesheet files. Offline, and skipped until the state and folders are
		// complete.
		try {
			await runLegacyMigration(this);
		} catch (err) {
			console.error('Lifeline: legacy migration failed', err);
			new Notice('Lifeline: the note migration will retry on the next launch.', 10000);
		}
		this.auth = new AuthManager(this);

		this.addSettingTab(new LifelineSettingTab(this.app, this));
		registerNoteChunkStyle(this);
		this.registerMarkdownCodeBlockProcessor('lifeline-dashboard', (_source, el, ctx) => {
			ctx.addChild(new DashboardBlock(this, el));
		});
		for (const kind of NOTE_VIEW_KINDS) {
			this.registerMarkdownCodeBlockProcessor(NOTE_VIEW_FENCES[kind], (_source, el, ctx) => {
				ctx.addChild(new NoteViewBlock(this, el, kind, ctx.sourcePath));
			});
		}
		registerDashboardView(this);
		this.register(() => {
			if (this.viewsNotifyTimer !== null) window.clearTimeout(this.viewsNotifyTimer);
		});

		this.addCommand({
			id: 'sync-now',
			name: 'Sync now',
			callback: () => {
				void this.syncNow();
			},
		});
		this.addCommand({
			id: 'open-sync-log',
			name: 'Open sync log',
			callback: () => {
				void this.openSyncLog();
			},
		});
		this.addCommand({
			id: 'export-runner-client',
			name: 'Export Google client for background sync',
			checkCallback: (checking) => {
				if (process.platform !== 'win32') return false;
				if (!checking) {
					try {
						new Notice(exportRunnerClient(this), 12000);
					} catch (err) {
						new Notice(
							err instanceof Error
								? err.message
								: 'Could not export the OAuth client for the background runner.',
						);
					}
				}
				return true;
			},
		});
		this.addCommand({
			id: 'support',
			name: 'Support',
			callback: () => {
				openSupportModal(this);
			},
		});
		this.addCommand({
			id: 'create-dashboard',
			name: 'Create dashboard note',
			checkCallback: (checking) => {
				if (!dashboardIncludesNote(this.settings.dashboardMode)) return false;
				if (!checking) void this.createDashboard();
				return true;
			},
		});
		this.addCommand({
			id: 'refresh-dashboard',
			name: 'Refresh dashboard note',
			checkCallback: (checking) => {
				if (!dashboardIncludesNote(this.settings.dashboardMode)) return false;
				if (!checking) void this.createDashboard({ open: false });
				return true;
			},
		});

		this.addRibbonIcon('refresh-cw', 'Sync YouTube backup', () => {
			void this.syncNow();
		});

		this.statusBarItem = this.addStatusBarItem();
		this.statusBarItem.addClass('lifeline-status-bar');
		this.registerDomEvent(this.statusBarItem, 'click', () => {
			void this.openSyncLog();
		});
		this.updateStatusBar();

		registerAutoSync(this);
		registerSupportPrompt(this);
	}

	onunload(): void {
		this.auth.dispose();
	}

	/** Sync entry point (command, ribbon, settings button, and the poll). */
	syncNow(options?: SyncRunOptions): Promise<SyncRunResult> {
		return runSync(this, options);
	}

	/** Fetch the playlist catalog (owned, saved, and imported ids) and adopt it. */
	async fetchPlaylistCatalog(): Promise<void> {
		const quota = new QuotaTracker(this.settings.quotaSoftLimit);
		// Saved playlists ride on subscriptions.list, the same call that feeds
		// Channels.md, so the refresh gains them for one extra quota unit.
		const [owned, { savedPlaylists }] = await Promise.all([
			listOwnedPlaylists(this.auth, quota),
			listSubscriptions(this.auth, quota),
		]);
		let playlists = mergeCatalog(owned.playlists, savedPlaylists);

		// Imported ids appear in neither list. Sync resolves them by id, so a
		// refresh that skipped that step would drop every imported saved playlist
		// the last sync adopted into "Not resolved yet". Resolve them here too.
		const catalogIds = new Set(playlists.map((playlist) => playlist.id));
		const unresolved = (this.settings.importedPlaylistIds ?? []).filter(
			(id) => !catalogIds.has(id) && !isSystemPlaylistId(id),
		);
		if (unresolved.length > 0) {
			try {
				playlists = mergeCatalog(
					playlists,
					await listPlaylistsByIds(unresolved, this.auth, quota, owned.ownerChannelId),
				);
			} catch {
				// A failed metadata call must not demote those ids to "Not resolved
				// yet": keep what the previous catalog knew about them.
				const resolved = new Set(playlists.map((playlist) => playlist.id));
				playlists = [
					...playlists,
					...this.settings.playlistCatalog.filter(
						(playlist) => unresolved.includes(playlist.id) && !resolved.has(playlist.id),
					),
				];
			}
		}
		await adoptCatalog(this, playlists);
	}

	/**
	 * Write Dashboard.md from current state and open it. Shared by the
	 * create-dashboard command, the settings mode change, and the sub-page
	 * refresh icon. Only valid while the Dashboard mode includes the note.
	 */
	async createDashboard(options?: { open?: boolean }): Promise<boolean> {
		if (!dashboardIncludesNote(this.settings.dashboardMode)) {
			new Notice('The dashboard note is off. Choose the note mode in settings.');
			return false;
		}
		if (this.stateLoadError) {
			new Notice(this.stateLoadError, 15000);
			return false;
		}
		try {
			const path = await writeDashboardNote(this);
			this.notifyViewsChanged();
			if (options?.open === false) return true;
			const file = this.app.vault.getAbstractFileByPath(path);
			if (file instanceof TFile) await this.app.workspace.getLeaf(false).openFile(file);
			return true;
		} catch (err) {
			console.error('Lifeline: could not write dashboard note', err);
			new Notice(err instanceof SyncError ? err.message : 'Could not write the dashboard note.');
			return false;
		}
	}

	/** Debounced repaint signal for every open native Lifeline view. */
	notifyViewsChanged(): void {
		if (this.viewsNotifyTimer !== null) return;
		this.viewsNotifyTimer = window.setTimeout(() => {
			this.viewsNotifyTimer = null;
			this.app.workspace.trigger(VIEWS_CHANGED);
		}, 50);
	}

	setSyncingIndicator(): void {
		this.syncing = true;
		this.statusBarItem.setText('Lifeline: syncing…');
	}

	/** ✓/⚠/✗ + last sync time; full details in the hover tooltip. */
	updateStatusBar(): void {
		this.syncing = false;
		const info = this.state.lastSync;
		if (!info) {
			this.statusBarItem.setText('Lifeline: never synced');
			this.statusBarItem.setAttribute('title', 'Lifeline has not synced yet. Select to open the sync log.');
			return;
		}
		const icon = info.status === 'ok' ? '✓' : info.status === 'warn' ? '⚠' : '✗';
		this.statusBarItem.setText(`Lifeline ${icon} ${formatTime(new Date(info.at))}`);
		const details =
			`Channels ${info.channels} · playlists ${info.playlists} · videos ${info.videos}` +
			` · quota ${info.quotaUnits} units${info.errorSummary ? ` · errors: ${info.errorSummary}` : ''}`;
		this.statusBarItem.setAttribute('title', `${details}\nSelect to open the sync log.`);
	}

	async openSyncLog(): Promise<void> {
		const adapter = this.app.vault.adapter;
		// Clean up a stale pre-JSON text log (best-effort, never blocks viewing).
		await removeLegacySyncLog(adapter, this.pluginDataPath('sync-log.md'));
		try {
			const entries = await readSyncLog(adapter, this.syncLogPath());
			if (entries.length === 0) {
				new Notice('No sync log yet. Run a sync first.');
				return;
			}
			new SyncLogModal(this.app, entries, this.settings.quotaSoftLimit).open();
		} catch (err) {
			console.error('Lifeline: could not read sync log', err);
			new Notice('Could not open the sync log.');
		}
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
		if (!this.syncing) this.notifyViewsChanged();
	}

	/** Plugin data folder (next to data.json): holds sync-log.json, never secrets. */
	private pluginDataPath(fileName: string): string {
		const pluginDir = this.manifest.dir ?? `${this.app.vault.configDir}/plugins/lifeline`;
		return normalizePath(`${pluginDir}/${fileName}`);
	}

	/** Sync log path: JSON run history written by sync.ts, shown by the log modal. */
	syncLogPath(): string {
		return this.pluginDataPath('sync-log.json');
	}

	// State persistence delegates to StateStore, which owns the state/ folder.
	// Each save swallows and logs its own failure so a bad write never aborts a
	// sync; the archive save throws on purpose so purge/restore can refuse to
	// half-apply.

	async savePlaylists(): Promise<void> {
		await this.stateStore.savePlaylists(this.state);
	}

	async saveAll(): Promise<void> {
		await this.stateStore.saveAll(this.state);
	}

	async savePurgedState(): Promise<void> {
		await this.stateStore.savePurged(this.purgedState);
	}

	/** Re-read the archive from disk, picking up an external wipe or edit. */
	async reloadPurgedState(): Promise<void> {
		this.purgedState = await this.stateStore.loadPurged();
	}
}
