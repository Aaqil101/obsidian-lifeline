/**
 * Cross-process sync lock.
 *
 * The plugin and the standalone Windows runner share one vault, so they must
 * not write notes and state at the same time. Each run claims `state/sync.lock`
 * before the first write and releases it when the run ends. The file is small
 * JSON: who holds it, the process id, and when it was claimed.
 *
 * Staleness is deliberately forgiving. A lock is stale when it is older than
 * two hours, when its pid is known to be dead (only where `process` exists),
 * or when the pid is our own (this process can only run one sync at a time,
 * so a lock in our name is a leftover). A corrupt lock is treated as absent.
 *
 * The claim is best effort: DataAdapter has no exclusive-create primitive, so
 * two processes that start in the same instant can both believe they won. The
 * window is milliseconds, and the runner also skips whenever Obsidian is
 * running, so the realistic overlap is a manual run against a scheduled one.
 * The writer re-reads the file after writing and gives up when it no longer
 * sees its own claim.
 */
import { normalizePath, type DataAdapter } from 'obsidian';

/** Who claimed the lock: the Obsidian plugin or the standalone runner. */
export type SyncLockOwner = 'plugin' | 'runner';

export interface SyncLock {
	/** Process id, or 0 when the host cannot report one. */
	pid: number;
	startedAt: number;
	owner: SyncLockOwner;
}

export const SYNC_LOCK_FILE = 'sync.lock';

/** A claim older than this is treated as abandoned. */
export const SYNC_LOCK_STALE_MS = 2 * 60 * 60_000;

/** How long a run waits for another process before giving up. */
export const DEFAULT_LOCK_WAIT_MS = 5 * 60_000;

/** Poll interval while waiting for the holder to finish. */
const LOCK_POLL_MS = 2_000;

export function syncLockPath(stateFolder: string): string {
	return normalizePath(`${stateFolder}/${SYNC_LOCK_FILE}`);
}

/** This process's id, or 0 where `process` is not exposed (mobile). */
export function currentProcessId(): number {
	const proc = (window as unknown as { process?: { pid?: unknown } }).process;
	return typeof proc?.pid === 'number' && proc.pid > 0 ? proc.pid : 0;
}

/**
 * Whether a pid is alive: true/false when it can be checked, null when this
 * host cannot check (no `process`, or the check itself failed).
 */
function pidAlive(pid: number): boolean | null {
	if (pid <= 0) return null;
	const proc = (window as unknown as { process?: { kill?: unknown } }).process;
	if (typeof proc?.kill !== 'function') return null;
	try {
		(proc.kill as (target: number, signal: number) => boolean)(pid, 0);
		return true;
	} catch (err) {
		// ESRCH means gone; EPERM means it exists but belongs to someone else,
		// which still counts as alive.
		const code = (err as { code?: string } | null)?.code;
		return code === 'EPERM' ? true : code === 'ESRCH' ? false : null;
	}
}

export function isSyncLockStale(lock: SyncLock, now: number = Date.now()): boolean {
	if (!Number.isFinite(lock.startedAt) || !Number.isFinite(lock.pid)) return true;
	if (now - lock.startedAt > SYNC_LOCK_STALE_MS) return true;
	const self = currentProcessId();
	if (self > 0 && lock.pid === self) return true;
	return pidAlive(lock.pid) === false;
}

/**
 * Drop a plugin claim at startup.
 *
 * Obsidian cannot open one vault in two windows and a fresh `onload` has no
 * run of its own, so any plugin claim found here is a leftover from a crash or
 * a reload, never a live run. Runner claims are left alone. This is what keeps
 * a pidless plugin claim (a host without `process`) from blocking the vault
 * until the two hour age cap.
 */
export async function clearPluginSyncLock(
	adapter: DataAdapter,
	stateFolder: string,
): Promise<boolean> {
	const lock = await readSyncLock(adapter, stateFolder);
	if (!lock || lock.owner !== 'plugin') return false;
	try {
		await adapter.remove(syncLockPath(stateFolder));
		return true;
	} catch (err) {
		console.warn('Lifeline: could not clear state/sync.lock', err);
		return false;
	}
}

function parseLock(raw: unknown): SyncLock | null {
	if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
	const record = raw as Record<string, unknown>;
	const pid = typeof record.pid === 'number' && Number.isFinite(record.pid) ? record.pid : -1;
	const startedAt =
		typeof record.startedAt === 'number' && Number.isFinite(record.startedAt)
			? record.startedAt
			: -1;
	const owner: SyncLockOwner = record.owner === 'runner' ? 'runner' : 'plugin';
	if (pid < 0 || startedAt < 0) return null;
	return { pid, startedAt, owner };
}

/** The current claim, or null when absent or unreadable. Never throws. */
export async function readSyncLock(
	adapter: DataAdapter,
	stateFolder: string,
): Promise<SyncLock | null> {
	const path = syncLockPath(stateFolder);
	try {
		if (!(await adapter.exists(path))) return null;
		return parseLock(JSON.parse(await adapter.read(path)));
	} catch {
		return null;
	}
}

/**
 * Claim the lock when it is free or stale. Returns the claim that was written,
 * or null when a live holder owns it. The post-write read makes a simultaneous
 * claim lose instead of both sides proceeding.
 */
export async function acquireSyncLock(
	adapter: DataAdapter,
	stateFolder: string,
	owner: SyncLockOwner,
): Promise<SyncLock | null> {
	const existing = await readSyncLock(adapter, stateFolder);
	if (existing && !isSyncLockStale(existing)) return null;
	const lock: SyncLock = {
		pid: currentProcessId(),
		startedAt: Date.now(),
		owner,
	};
	const path = syncLockPath(stateFolder);
	await adapter.write(path, JSON.stringify(lock, null, '\t'));
	const written = await readSyncLock(adapter, stateFolder);
	if (
		!written ||
		written.startedAt !== lock.startedAt ||
		written.pid !== lock.pid ||
		written.owner !== lock.owner
	) {
		return null;
	}
	// A zero pid cannot be checked for liveness, so a holder that crashes
	// still blocks until the age cap. That is the documented fallback.
	return lock;
}

/** Remove the lock only when it is still ours. */
export async function releaseSyncLock(
	adapter: DataAdapter,
	stateFolder: string,
	lock: SyncLock,
): Promise<void> {
	const current = await readSyncLock(adapter, stateFolder);
	if (
		!current ||
		current.startedAt !== lock.startedAt ||
		current.pid !== lock.pid
	) {
		return;
	}
	try {
		await adapter.remove(syncLockPath(stateFolder));
	} catch (err) {
		console.warn('Lifeline: could not release state/sync.lock', err);
	}
}

export interface WaitForSyncLockOptions {
	owner: SyncLockOwner;
	timeoutMs?: number;
	/** Called once, the first time the wait actually blocks. */
	onWait?: (holder: SyncLock | null) => void;
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/**
 * Claim the lock, waiting for a live holder to finish. Returns the claim, or
 * null when the wait expires. `onWait` fires once so a UI can say what is
 * happening without repainting on every poll.
 */
export async function waitForSyncLock(
	adapter: DataAdapter,
	stateFolder: string,
	options: WaitForSyncLockOptions,
): Promise<SyncLock | null> {
	const timeoutMs = Math.max(0, options.timeoutMs ?? DEFAULT_LOCK_WAIT_MS);
	const deadline = Date.now() + timeoutMs;
	let announced = false;
	for (;;) {
		const claimed = await acquireSyncLock(adapter, stateFolder, options.owner);
		if (claimed) return claimed;
		const holder = await readSyncLock(adapter, stateFolder);
		if (holder && !isSyncLockStale(holder)) {
			if (!announced) {
				announced = true;
				options.onWait?.(holder);
			}
		}
		if (Date.now() >= deadline) return null;
		await sleep(Math.min(LOCK_POLL_MS, Math.max(0, deadline - Date.now())));
	}
}
