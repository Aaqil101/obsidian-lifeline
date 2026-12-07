/**
 * The runner's own small state: consecutive failures and the next allowed
 * attempt.
 *
 * The plugin's poll keeps its backoff in memory, but every runner invocation
 * is a new process, so the penalty has to survive on disk. It lives beside
 * config.json, never in the vault. A success removes the file, so an ordinary
 * install carries no extra state.
 */
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { appDir } from './config';
import { writeFileAtomic } from './atomic';

export interface RunnerState {
	/** Consecutive failed automatic runs. */
	failures: number;
	/** Epoch ms before which a non-forced run does nothing. 0 means none. */
	nextAttemptAt: number;
	/** Epoch ms of the most recent failure. */
	lastFailedAt: number;
}

/** First retry after a failure. */
export const BACKOFF_BASE_MS = 15 * 60_000;
/** Doubling cap: at most two hours between retries. */
export const BACKOFF_MAX_MS = 2 * 60 * 60_000;

const STATE_FILE = 'runner-state.json';

export function runnerStatePath(): string {
	return path.join(appDir(), STATE_FILE);
}

function emptyState(): RunnerState {
	return { failures: 0, nextAttemptAt: 0, lastFailedAt: 0 };
}

/** The persisted state, or empty defaults. A corrupt file is ignored. */
export function readRunnerState(): RunnerState {
	const file = runnerStatePath();
	if (!existsSync(file)) return emptyState();
	try {
		const raw: unknown = JSON.parse(readFileSync(file, 'utf8'));
		if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return emptyState();
		const record = raw as Record<string, unknown>;
		const failures =
			typeof record.failures === 'number' && Number.isFinite(record.failures)
				? Math.max(0, Math.floor(record.failures))
				: 0;
		const nextAttemptAt =
			typeof record.nextAttemptAt === 'number' && Number.isFinite(record.nextAttemptAt)
				? Math.max(0, record.nextAttemptAt)
				: 0;
		const lastFailedAt =
			typeof record.lastFailedAt === 'number' && Number.isFinite(record.lastFailedAt)
				? Math.max(0, record.lastFailedAt)
				: 0;
		return { failures, nextAttemptAt, lastFailedAt };
	} catch {
		return emptyState();
	}
}

/** Bump the failure count and schedule the next attempt. */
export function recordFailure(state: RunnerState, now: number = Date.now()): RunnerState {
	const failures = state.failures + 1;
	const delay = Math.min(BACKOFF_BASE_MS * 2 ** (failures - 1), BACKOFF_MAX_MS);
	const next: RunnerState = {
		failures,
		nextAttemptAt: now + delay,
		lastFailedAt: now,
	};
	writeFileAtomic(runnerStatePath(), `${JSON.stringify(next, null, '\t')}\n`);
	return next;
}

/** A run succeeded (ok or warn): forget the penalty. */
export function clearFailures(): void {
	try {
		if (existsSync(runnerStatePath())) rmSync(runnerStatePath());
	} catch {
		// A leftover state file only causes one extra wait; never fail a run.
	}
}
