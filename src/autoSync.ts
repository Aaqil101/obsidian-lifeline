/**
 * Automatic sync. One attempt shortly after launch, then a self-arming timer:
 * the interval setting is a threshold against the last successful run, not a
 * timer of its own. The timer sleeps at most a minute, so a changed setting is
 * noticed promptly, but it lands exactly on the due moment when that is closer,
 * so a 10 minute interval does not drift to the next poll. The timer belongs
 * to the plugin: it stops when Obsidian closes, and a closed vault is the
 * standalone runner's job.
 *
 * Every attempt skips when the account is not connected, the backup is paused
 * on `stateLoadError`, the browser reports offline, or a run is already in
 * flight. A failed automatic run backs off (15 minutes, doubling, capped at 2
 * hours) so an offline session does not spend quota on every check. The penalty
 * is in-memory only: a reload starts at the normal interval again, and any
 * later success clears it. Both automatic and manual runs update
 * `state.lastSuccessAt`, so a manual success counts too.
 *
 * Successful automatic runs stay quiet. Failures and warnings still post their
 * Notice, because those carry something the user may need to fix.
 */
import type LifelinePlugin from './main';
import { isSyncInFlight } from './sync';

/** Wait for the vault to settle before the first check. */
const AUTO_SYNC_DELAY_MS = 15_000;
/** Longest sleep between checks. Short enough that a changed interval applies
 *  within a minute, and that a recovered connection is noticed quickly. */
const AUTO_SYNC_POLL_MS = 60_000;
/** First retry after a failed automatic run. */
const AUTO_SYNC_BACKOFF_MS = 15 * 60_000;
/** Doubling cap, so an outage still retries at most twice an hour. */
const AUTO_SYNC_BACKOFF_MAX_MS = 2 * 60 * 60_000;

export function registerAutoSync(plugin: LifelinePlugin): void {
	// Consecutive automatic failures, and the wall-clock moment a retry is
	// allowed. Reset whenever a run succeeds after the last failure.
	let failures = 0;
	let lastFailedAt = 0;
	let nextAttemptAt = 0;
	let timer: number | null = null;
	let disposed = false;

	const ready = (): boolean =>
		plugin.auth.isConnected() &&
		!plugin.stateLoadError &&
		window.navigator.onLine !== false;

	const dueAt = (): number =>
		(plugin.state.lastSuccessAt ?? 0) + plugin.settings.syncIntervalMinutes * 60_000;

	const isDue = (now: number): boolean => now >= Math.max(dueAt(), nextAttemptAt);

	const arm = (delayMs: number): void => {
		if (disposed) return;
		if (timer !== null) window.clearTimeout(timer);
		timer = window.setTimeout(() => {
			timer = null;
			void attempt();
		}, Math.max(0, delayMs));
	};

	/** Wake exactly on the due moment when it is less than a minute away,
	 *  otherwise wake in a minute to re-check the setting and the state. */
	const scheduleNext = (): void => {
		if (!ready() || isSyncInFlight()) {
			arm(AUTO_SYNC_POLL_MS);
			return;
		}
		arm(Math.min(AUTO_SYNC_POLL_MS, Math.max(dueAt(), nextAttemptAt) - Date.now()));
	};

	const attempt = async (): Promise<void> => {
		if (disposed) return;
		// A success since the last automatic failure (manual syncs included)
		// clears the penalty, so a recovered connection resumes normally.
		if ((plugin.state.lastSuccessAt ?? 0) > lastFailedAt) {
			failures = 0;
			nextAttemptAt = 0;
		}
		if (!ready() || isSyncInFlight() || !isDue(Date.now())) {
			scheduleNext();
			return;
		}
		try {
			const result = await plugin.syncNow({ quietSuccess: true });
			if (result.status !== 'error') {
				failures = 0;
				nextAttemptAt = 0;
				return;
			}
			failures += 1;
			lastFailedAt = result.startedAt;
			nextAttemptAt =
				Date.now() + Math.min(AUTO_SYNC_BACKOFF_MS * 2 ** (failures - 1), AUTO_SYNC_BACKOFF_MAX_MS);
		} catch (err) {
			// A rejected run must not kill the timer chain: treat it like a
			// failed run so the next attempt backs off instead of hammering.
			console.error('Lifeline: automatic sync failed', err);
			failures += 1;
			lastFailedAt = Date.now();
			nextAttemptAt =
				Date.now() + Math.min(AUTO_SYNC_BACKOFF_MS * 2 ** (failures - 1), AUTO_SYNC_BACKOFF_MAX_MS);
		} finally {
			scheduleNext();
		}
	};

	plugin.register(() => {
		disposed = true;
		if (timer !== null) window.clearTimeout(timer);
	});
	arm(AUTO_SYNC_DELAY_MS);
}
