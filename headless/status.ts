/**
 * Read-only status for `status`, `status --json`, and the tray host.
 *
 * This path never runs a sync, never calls the network, and never writes notes.
 * It does load state through `StateStore`, which is the same reader the engine
 * uses, so a corrupt file is reported the same way it would be during a run.
 */
import type { DataAdapter } from 'obsidian';
import { StateStore } from '../src/stateStore';
import { readSyncLock, type SyncLock } from '../src/syncLock';
import type { LastSyncInfo } from '../src/types';
import { hasCredentials } from './credentials';
import { configDirName, resolvePluginDir, type RunnerConfig } from './config';
import { FsVault } from './fsVault';
import { loadRunnerSettings, readPluginManifest, toVaultRelative } from './host';
import { isObsidianRunning } from './process';
import { readRunnerState } from './runnerState';

export interface RunnerStatus {
	version: string;
	pluginVersion: string;
	vaultPath: string;
	pluginDir: string;
	intervalMinutes: number;
	lastSync: LastSyncInfo | null;
	lastSuccessAt: number | null;
	dueAt: number | null;
	due: boolean;
	/** When a failed-run penalty expires, or null when there is none. */
	backoffUntil: number | null;
	backoffFailures: number;
	obsidianRunning: boolean;
	lock: SyncLock | null;
	credentials: boolean;
	stateError: string | null;
}

export async function collectStatus(
	config: RunnerConfig,
	version: string,
): Promise<RunnerStatus> {
	const pluginDir = resolvePluginDir(config);
	const manifest = readPluginManifest(pluginDir);
	const settings = loadRunnerSettings(pluginDir);
	const vault = new FsVault(config.vaultPath, configDirName(pluginDir));
	const stateStore = new StateStore(
		vault.adapter as unknown as DataAdapter,
		toVaultRelative(vault, pluginDir),
	);
	const stateFolder = `${toVaultRelative(vault, pluginDir)}/state`;
	const loaded = await stateStore.load();
	const lock = await readSyncLock(vault.adapter as unknown as DataAdapter, stateFolder);
	const lastSuccessAt = loaded.state.lastSuccessAt ?? null;
	const dueAt =
		lastSuccessAt === null
			? Date.now()
			: lastSuccessAt + settings.syncIntervalMinutes * 60_000;
	const runnerState = readRunnerState();
	const now = Date.now();
	return {
		version,
		pluginVersion: manifest.version,
		vaultPath: config.vaultPath,
		pluginDir,
		intervalMinutes: settings.syncIntervalMinutes,
		lastSync: loaded.state.lastSync,
		lastSuccessAt,
		dueAt,
		due: now >= dueAt,
		backoffUntil: runnerState.nextAttemptAt > now ? runnerState.nextAttemptAt : null,
		backoffFailures: runnerState.failures,
		obsidianRunning: isObsidianRunning(),
		lock,
		credentials: hasCredentials(),
		stateError: loaded.warning,
	};
}

function formatDateTime(ms: number): string {
	return new Date(ms).toLocaleString(undefined, {
		year: 'numeric',
		month: 'short',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
	});
}

function formatClock(ms: number): string {
	return new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

/** "5h 58m", "3m", "now". */
function formatRemaining(ms: number): string {
	if (ms <= 0) return 'now';
	const minutes = Math.ceil(ms / 60_000);
	if (minutes < 60) return `${minutes}m`;
	const hours = Math.floor(minutes / 60);
	const rest = minutes % 60;
	return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

/** Human-readable lines for a terminal. */
export function formatStatus(status: RunnerStatus): string[] {
	const last = status.lastSync;
	const dueAt = status.dueAt ?? Date.now();
	const next = status.due
		? 'Next: now'
		: `Next: ${formatDateTime(dueAt)} (${formatRemaining(dueAt - Date.now())})`;
	const lines = [
		`Lifeline runner ${status.version}`,
		`Vault: ${status.vaultPath}`,
		`Plugin: ${status.pluginDir} (${status.pluginVersion})`,
		last
			? `Last sync: ${last.status} at ${formatDateTime(last.at)} (${last.playlists} playlists, ${last.videos} videos)`
			: 'Last sync: never',
		next,
		...(status.backoffUntil
			? [
					`Backoff: until ${formatDateTime(status.backoffUntil)} after ${status.backoffFailures} failed run(s)`,
				]
			: []),
		`Obsidian: ${status.obsidianRunning ? 'running' : 'not running'}`,
		status.lock
			? `Lock: held by ${status.lock.owner} (pid ${status.lock.pid}) since ${formatClock(status.lock.startedAt)}`
			: 'Lock: free',
		`Credentials: ${status.credentials ? 'present' : 'missing'}`,
		`State: ${status.stateError ?? 'ok'}`,
	];
	return lines;
}

/**
 * Short text for the tray tooltip: two lines, plus a backoff line after a
 * failure. ASCII only, because the AHK host reads this through the console
 * code page, where symbols and emoji are not safe.
 */
export function formatTray(status: RunnerStatus): string {
	const last = status.lastSync;
	const first = last
		? `Lifeline ${last.status.toUpperCase()} ${formatClock(last.at)}`
		: 'Lifeline: never synced';
	const next = status.due
		? 'Next: now'
		: `Next: ${formatClock(status.dueAt ?? Date.now())} (${formatRemaining((status.dueAt ?? Date.now()) - Date.now())})`;
	const obsidian = status.obsidianRunning ? 'Obsidian on' : 'Obsidian off';
	const lines = [`${first}\n${next} - ${obsidian}`];
	if (status.version !== status.pluginVersion) {
		lines.push(`Version mismatch: runner ${status.version}, plugin ${status.pluginVersion}`);
	}
	if (status.backoffUntil) {
		lines.push(`Backoff until ${formatClock(status.backoffUntil)}`);
	}
	return lines.join('\n');
}

/** Stable machine shape for scripts and the tray if it ever needs fields. */
export function statusJson(status: RunnerStatus): string {
	return JSON.stringify(status, null, 2);
}
