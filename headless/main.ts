/**
 * The standalone runner's command line.
 *
 *   login    one-time OAuth + DPAPI setup, terminal only
 *   sync     run the shared engine when due (or --force)
 *   gate     report whether a sync would start, and why
 *   status   read-only report, --json, --tray, or --card
 *   check    validate the vault, plugin folder, version, credentials, state
 *
 * Exit codes: 0 ok or skipped, 1 sync failed, 2 configuration or check failed.
 * Task Scheduler restarts on 1 and 2.
 */
import { nodeFs, nodePath, nodeProcess } from '../src/nodeRuntime';
import type { DataAdapter } from 'obsidian';
import { StateStore } from '../src/stateStore';
import type { SyncRunResult } from '../src/types';
import {
	appendLog,
	ConfigError,
	configDirName,
	loadConfig,
	resolveLogPath,
	resolvePluginDir,
	type RunnerConfig,
} from './config';
import { readCredentials } from './credentials';
import {
	buildRunnerHost,
	loadRunnerSettings,
	readLastSuccessAt,
	readPluginManifest,
	toVaultRelative,
	type RunnerHost,
} from './host';
import { runLogin } from './login';
import { setNoticeSink } from './obsidianShim';
import { writeOut } from './output';
import { isLifelineLoaded } from './pluginState';
import { isObsidianRunning } from './process';
import { collectStatus, formatCard, formatStatus, formatTray, obsidianText, statusJson } from './status';
import { FsVault } from './fsVault';
import { clearFailures, readRunnerState, recordFailure } from './runnerState';

declare const __LIFELINE_VERSION__: string;

const VERSION = __LIFELINE_VERSION__;

interface Args {
	command: string;
	vault?: string;
	pluginDir?: string;
	force: boolean;
	json: boolean;
	tray: boolean;
	card: boolean;
	help: boolean;
}

function usage(): void {
	writeOut(`Lifeline background sync ${VERSION}

Usage:
  lifeline-sync login [--vault <path>] [--plugin-dir <path>]
                                         Connect Google once (terminal only)
  lifeline-sync sync [--force]           Sync now if due
  lifeline-sync gate                     Report whether a sync would start
  lifeline-sync status [--json|--tray|--card]
                                         Show last run, due time, lock
  lifeline-sync check                    Validate setup without the network

Login finds the plugin in any config folder; pass --plugin-dir when it cannot.

The runner uses the plugin's data.json and state folder. It skips while
Obsidian has this vault open with Lifeline loaded, because the plugin's own
poll owns the vault then. Obsidian open on another vault, or with Lifeline
disabled, does not block it.`);
}

function parseArgs(argv: string[]): Args {
	const [command = '', ...rest] = argv;
	let vault: string | undefined;
	let pluginDir: string | undefined;
	let force = false;
	let json = false;
	let tray = false;
	let card = false;
	let help = false;
	for (let index = 0; index < rest.length; index += 1) {
		const arg = rest[index] ?? '';
		if (arg === '--force') force = true;
		else if (arg === '--json') json = true;
		else if (arg === '--tray') tray = true;
		else if (arg === '--card') card = true;
		else if (arg === '--vault') {
			vault = rest[index + 1];
			index += 1;
		} else if (arg.startsWith('--vault=')) {
			vault = arg.slice('--vault='.length);
		} else if (arg === '--plugin-dir') {
			pluginDir = rest[index + 1];
			index += 1;
		} else if (arg.startsWith('--plugin-dir=')) {
			pluginDir = arg.slice('--plugin-dir='.length);
		} else if (arg === '--help' || arg === '-h') {
			help = true;
		} else {
			throw new ConfigError(`Unknown option: ${arg}`);
		}
	}
	return { command, vault, pluginDir, force, json, tray, card, help };
}

function errorText(err: unknown): string {
	return err instanceof Error ? err.message : String(err);
}

async function runStatus(config: RunnerConfig, args: Args): Promise<number> {
	const status = await collectStatus(config, VERSION);
	if (args.json) writeOut(statusJson(status));
	else if (args.tray) writeOut(formatTray(status));
	else if (args.card) writeOut(formatCard(status));
	else writeOut(formatStatus(status).join('\n'));
	return 0;
}

interface CheckLine {
	ok: boolean;
	text: string;
}

async function runCheck(config: RunnerConfig): Promise<number> {
	const lines: CheckLine[] = [];
	const add = (ok: boolean, text: string): void => {
		lines.push({ ok, text });
	};

	let pluginDir = '';
	let pluginDirError: string | null = null;
	try {
		pluginDir = resolvePluginDir(config);
	} catch (err) {
		pluginDirError = errorText(err);
	}
	const vault = new FsVault(config.vaultPath, pluginDir ? configDirName(pluginDir) : '');
	let vaultOk = false;
	try {
		if (!nodeFs.existsSync(config.vaultPath)) throw new Error('path does not exist');
		vaultOk = true;
		add(true, `vault: ${config.vaultPath}`);
	} catch (err) {
		add(false, `vault: ${errorText(err)} (${config.vaultPath})`);
	}

	let relativePluginDir = '';
	if (vaultOk) {
		if (pluginDirError) {
			add(false, `plugin: ${pluginDirError}`);
		} else {
			try {
				const manifest = readPluginManifest(pluginDir);
				relativePluginDir = toVaultRelative(vault, pluginDir);
				add(true, `plugin: ${pluginDir}`);
				if (manifest.version === VERSION) {
					add(true, `version: ${VERSION}`);
				} else {
					add(false, `version: runner ${VERSION}, plugin ${manifest.version}. Run "npm run build:cli".`);
				}
			} catch (err) {
				add(false, `plugin: ${errorText(err)}`);
			}
		}
	}

	if (vaultOk && relativePluginDir) {
		try {
			const settings = loadRunnerSettings(pluginDir);
			const missing: string[] = [];
			if (!settings.outputFolder) missing.push('Output folder');
			if (!settings.journalFolder) missing.push('Journal folder');
			if (missing.length === 0) {
				add(true, `settings: ${settings.outputFolder}, journal ${settings.journalFolder}`);
			} else {
				add(false, `settings: set ${missing.join(' and ')} in Obsidian first`);
			}
			add(true, `interval: ${settings.syncIntervalMinutes} minutes`);
		} catch (err) {
			add(false, `settings: ${errorText(err)}`);
		}

		try {
			const stateStore = new StateStore(
				vault.adapter as unknown as DataAdapter,
				relativePluginDir,
			);
			const loaded = await stateStore.load();
			if (loaded.warning) add(false, `state: ${loaded.warning}`);
			else add(true, 'state: loaded');
		} catch (err) {
			add(false, `state: ${errorText(err)}`);
		}
	}

	try {
		const credentials = readCredentials();
		if (credentials) add(true, 'credentials: readable');
		else add(false, 'credentials: missing. Run "lifeline-sync login".');
	} catch (err) {
		add(false, `credentials: ${errorText(err)}`);
	}

	try {
		const status = await collectStatus(config, VERSION);
		add(
			true,
			status.lock
				? `lock: held by ${status.lock.owner} (pid ${status.lock.pid})`
				: 'lock: free',
		);
		add(true, `obsidian: ${obsidianText(status.obsidianRunning, status.pluginRunning)}`);
	} catch {
		// collectStatus repeated work already reported above; the lock line is
		// informational and its failure must not change the result.
	}

	for (const line of lines) {
		writeOut(`${line.ok ? 'ok  ' : 'FAIL'}  ${line.text}`);
	}
	const failed = lines.some((line) => !line.ok);
	writeOut('');
	writeOut(failed ? 'Check failed.' : 'Check passed.');
	return failed ? 2 : 0;
}

function summarize(result: SyncRunResult): string {
	const base =
		`${result.status.toUpperCase()}: ${result.channelsSynced} channels, ` +
		`${result.playlistsSynced} playlists, ${result.videosFound} videos, ` +
		`${result.quotaUnits} quota units`;
	if (result.errors.length === 0) return base;
	const first = result.errors[0];
	const detail = first ? `${first.kind}/${first.resource}: ${first.message}` : 'unknown error';
	return `${base}. ${result.errors.length} error(s), first: ${detail}`;
}

/** Free, Obsidian without Lifeline, or Obsidian with Lifeline loaded. */
type GateReason = 'free' | 'obsidian' | 'obsidian-plugin';

interface GateDecision {
	reason: GateReason;
	/** True when the plugin's own poll owns the vault, so this run must not start. */
	skip: boolean;
}

/**
 * Decide whether the runner may write right now. Reading two local files is
 * all this costs: no state load, no network, no writes.
 */
function gate(config: RunnerConfig): GateDecision {
	if (!isObsidianRunning()) return { reason: 'free', skip: false };
	let pluginDir: string;
	try {
		pluginDir = resolvePluginDir(config);
	} catch {
		// A missing plugin folder is a configuration problem, reported by the
		// sync path with next steps. It must not read as "the plugin is running".
		return { reason: 'obsidian', skip: false };
	}
	if (!isLifelineLoaded(config.vaultPath, configDirName(pluginDir))) {
		return { reason: 'obsidian', skip: false };
	}
	return { reason: 'obsidian-plugin', skip: config.skipWhenObsidianRuns !== false };
}

/** One stable line for the tray host: `gate run|skip <reason>`. */
function runGate(config: RunnerConfig): number {
	const decision = gate(config);
	writeOut(`gate ${decision.skip ? 'skip' : 'run'} ${decision.reason}`);
	return 0;
}

async function runSyncCommand(
	config: RunnerConfig,
	args: Args,
	logTarget: string,
): Promise<number> {
	if (gate(config).skip) {
		writeOut('Obsidian has this vault open with Lifeline loaded; its own poll owns syncing. Skipping.');
		return 0;
	}
	const runnerState = readRunnerState();
	if (!args.force && runnerState.nextAttemptAt > Date.now()) {
		writeOut(
			`Backing off until ${new Date(runnerState.nextAttemptAt).toLocaleString()} ` +
				`after ${runnerState.failures} failed run(s).`,
		);
		return 0;
	}
	// The due check reads only data.json and runtime.json. Loading the full
	// archive every minute would defeat the point of the interval.
	const pluginDir = resolvePluginDir(config);
	const settings = loadRunnerSettings(pluginDir);
	const dueAt = (readLastSuccessAt(pluginDir) ?? 0) + settings.syncIntervalMinutes * 60_000;
	if (!args.force && Date.now() < dueAt) {
		writeOut(`Not due until ${new Date(dueAt).toLocaleString()}.`);
		return 0;
	}
	let host: RunnerHost;
	try {
		host = await buildRunnerHost(config, VERSION);
	} catch (err) {
		if (err instanceof ConfigError) {
			console.error(`Lifeline: ${err.message}`);
			appendLog(logTarget, `error: ${err.message}`);
			return 2;
		}
		throw err;
	}
	if (host.stateLoadError) {
		console.error(host.stateLoadError);
		appendLog(logTarget, `error: ${host.stateLoadError}`);
		return 2;
	}
	const result = await host.syncNow({
		quietSuccess: true,
		lockOwner: 'runner',
		lockWaitMs: 10_000,
	});
	const summary = summarize(result);
	writeOut(summary);
	appendLog(logTarget, summary);
	if (result.errors.length > 0) {
		for (const error of result.errors) {
			appendLog(logTarget, `  ${error.kind}/${error.resource}: ${error.message}`);
		}
	}
	if (result.status === 'error') {
		const next = recordFailure(runnerState);
		appendLog(
			logTarget,
			`backoff: next attempt at ${new Date(next.nextAttemptAt).toLocaleString()} ` +
				`after ${next.failures} failure(s)`,
		);
		return 1;
	}
	clearFailures();
	return 0;
}

async function main(argv: string[]): Promise<number> {
	let args: Args;
	try {
		args = parseArgs(argv);
	} catch (err) {
		console.error(`Lifeline: ${errorText(err)}`);
		usage();
		return 2;
	}
	if (!args.command || args.help || args.command === 'help' || args.command === '--help' || args.command === '-h') {
		usage();
		return args.command ? 0 : 2;
	}
	if (args.command === 'login') {
		await runLogin({ vaultPath: args.vault, pluginDir: args.pluginDir });
		return 0;
	}

	let config = loadConfig();
	if (args.vault) config = { ...config, vaultPath: nodePath.resolve(args.vault) };
	if (args.pluginDir) config = { ...config, pluginDir: nodePath.resolve(args.pluginDir) };
	const logTarget = resolveLogPath(config);
	setNoticeSink((message) => appendLog(logTarget, `notice: ${message}`));

	switch (args.command) {
		case 'status':
			return await runStatus(config, args);
		case 'gate':
			return runGate(config);
		case 'check':
			return await runCheck(config);
		case 'sync':
			return await runSyncCommand(config, args, logTarget);
		default:
			throw new ConfigError(`Unknown command: ${args.command}`);
	}
}

main(nodeProcess.argv.slice(2))
	.then((code) => {
		nodeProcess.exitCode = code;
	})
	.catch((err: unknown) => {
		if (err instanceof ConfigError) {
			console.error(`Lifeline: ${err.message}`);
		} else {
			console.error('Lifeline:', err instanceof Error ? (err.stack ?? err.message) : String(err));
		}
		nodeProcess.exitCode = 2;
	});
