/**
 * Runner configuration and paths.
 *
 * Everything non-secret lives in `%APPDATA%\lifeline-sync\config.json`:
 * which vault to sync, which OAuth client to use, and where the text log goes.
 * Secrets live in `credentials.dat` next to it, never here.
 */
import { nodeFs, nodeOs, nodePath, nodeProcess, type DirentLike } from '../src/nodeRuntime';
import { writeFileAtomic } from './atomic';

export const APP_DIR_NAME = 'lifeline-sync';
export const CONFIG_FILE = 'config.json';
export const CREDENTIALS_FILE = 'credentials.dat';
export const LOG_FILE = 'lifeline.log';

/** A configuration problem the user can fix, reported without a stack trace. */
export class ConfigError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'ConfigError';
	}
}

export interface RunnerConfig {
	/** Absolute path to the vault root. */
	vaultPath: string;
	/** Absolute path to the Lifeline plugin folder. Derived when absent. */
	pluginDir?: string;
	/** OAuth client id. Not a secret. */
	clientId: string;
	/** Optional absolute path for the text log. */
	logPath?: string;
	/** Skip a run while Obsidian has this vault open with Lifeline loaded. Defaults to true. */
	skipWhenObsidianRuns?: boolean;
}

export function appDir(): string {
	// LIFELINE_SYNC_HOME keeps tests and portable installs out of the real
	// %APPDATA% folder. A user who sets it owns the whole folder.
	const override = nodeProcess.env.LIFELINE_SYNC_HOME;
	if (override) return nodePath.resolve(override);
	const roaming = nodeProcess.env.APPDATA ?? nodePath.join(nodeOs.homedir(), 'AppData', 'Roaming');
	return nodePath.join(roaming, APP_DIR_NAME);
}

export function configPath(): string {
	return nodePath.join(appDir(), CONFIG_FILE);
}

export function credentialsPath(): string {
	return nodePath.join(appDir(), CREDENTIALS_FILE);
}

export function defaultLogPath(): string {
	return nodePath.join(appDir(), LOG_FILE);
}

/**
 * Find the plugin folder inside a vault. Obsidian's config folder name is
 * user-configurable, so look for `<config>/plugins/lifeline/manifest.json`
 * under every top-level folder instead of assuming a particular name.
 */
export function findPluginDir(vaultPath: string): string | null {
	const root = nodePath.resolve(vaultPath);
	let entries: DirentLike[];
	try {
		entries = nodeFs.readdirSync(root, { withFileTypes: true });
	} catch {
		return null;
	}
	for (const entry of entries) {
		if (!entry.isDirectory()) continue;
		const candidate = nodePath.join(root, entry.name, 'plugins', 'lifeline');
		if (nodeFs.existsSync(nodePath.join(candidate, 'manifest.json'))) return candidate;
	}
	return null;
}

/** The config folder name behind a plugin folder path. */
export function configDirName(pluginDir: string): string {
	return nodePath.basename(nodePath.dirname(nodePath.dirname(nodePath.resolve(pluginDir))));
}

/** The plugin folder inside the configured vault. */
export function resolvePluginDir(config: RunnerConfig): string {
	if (config.pluginDir) return nodePath.resolve(config.pluginDir);
	const found = findPluginDir(config.vaultPath);
	if (found) return found;
	throw new ConfigError(
		`Could not find the Lifeline plugin under ${config.vaultPath}. ` +
			'Run "lifeline-sync login --vault <path>" to set it, or pass --plugin-dir.',
	);
}

/** Text log for runs that happen while Obsidian is closed. */
export function resolveLogPath(config: RunnerConfig): string {
	return config.logPath ? nodePath.resolve(config.logPath) : defaultLogPath();
}

function asString(value: unknown): string {
	return typeof value === 'string' ? value.trim() : '';
}

/** Read and validate `config.json`. Throws ConfigError with next steps. */
export function loadConfig(): RunnerConfig {
	const file = configPath();
	if (!nodeFs.existsSync(file)) {
		throw new ConfigError(
			`No runner configuration at ${file}. Run "lifeline-sync login" first, or pass --vault to create one.`,
		);
	}
	let raw: unknown;
	try {
		raw = JSON.parse(nodeFs.readFileSync(file, 'utf8'));
	} catch {
		throw new ConfigError(`Could not read ${file}. Fix or delete it, then run "lifeline-sync login".`);
	}
	if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
		throw new ConfigError(`${file} is not a JSON object. Run "lifeline-sync login" to rewrite it.`);
	}
	const record = raw as Record<string, unknown>;
	const vaultPath = asString(record.vaultPath);
	const clientId = asString(record.clientId);
	if (!vaultPath) {
		throw new ConfigError(`${file} has no vaultPath. Run "lifeline-sync login" to set it.`);
	}
	if (!clientId) {
		throw new ConfigError(`${file} has no clientId. Run "lifeline-sync login" to set it.`);
	}
	const config: RunnerConfig = { vaultPath: nodePath.resolve(vaultPath), clientId };
	const pluginDir = asString(record.pluginDir);
	if (pluginDir) config.pluginDir = nodePath.resolve(pluginDir);
	const logPath = asString(record.logPath);
	if (logPath) config.logPath = nodePath.resolve(logPath);
	if (record.skipWhenObsidianRuns === false) config.skipWhenObsidianRuns = false;
	return config;
}

export function saveConfig(config: RunnerConfig): void {
	const payload: RunnerConfig = {
		vaultPath: nodePath.resolve(config.vaultPath),
		clientId: config.clientId,
	};
	if (config.pluginDir) payload.pluginDir = nodePath.resolve(config.pluginDir);
	if (config.logPath) payload.logPath = nodePath.resolve(config.logPath);
	if (config.skipWhenObsidianRuns === false) payload.skipWhenObsidianRuns = false;
	writeFileAtomic(configPath(), `${JSON.stringify(payload, null, '\t')}\n`);
}

/** Rotated at 1 MB: one previous file is kept, the rest is dropped. */
const LOG_ROTATE_BYTES = 1_000_000;

/** Local wall-clock time as `YYYY-MM-DD HH:MM:SS`. */
function logTimestamp(date: Date): string {
	const pad = (value: number): string => String(value).padStart(2, '0');
	return (
		`${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
		`${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
	);
}

/** Append one timestamped line in local time, rotating first. Never throws. */
export function appendLog(target: string, message: string): void {
	const line = `[${logTimestamp(new Date())}] ${message}\n`;
	try {
		if (nodeFs.existsSync(target) && nodeFs.statSync(target).size > LOG_ROTATE_BYTES) {
			writeFileAtomic(`${target}.1`, nodeFs.readFileSync(target, 'utf8'));
			writeFileAtomic(target, '');
		}
		nodeFs.appendFileSync(target, line, 'utf8');
	} catch {
		// Logging must never be the reason a sync fails.
	}
}
