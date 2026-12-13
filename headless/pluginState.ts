/**
 * Whether the Lifeline plugin is loaded in the vault the runner serves.
 *
 * A running Obsidian process is not enough to know the vault is covered: the
 * plugin may be disabled, or Obsidian may have a different vault open, either
 * of which leaves this vault without a poll of its own. Obsidian exposes no
 * list of loaded plugins to another process, so this reads the two state files
 * it does maintain:
 *
 *  - `<vault>/<config>/community-plugins.json` names every enabled plugin in
 *    this vault.
 *  - `%APPDATA%/obsidian/obsidian.json` marks the vault windows Obsidian has
 *    open.
 *
 * Both checks are best effort, and each falls back to the answer that does not
 * strand the backup: an unreadable enabled list means "not enabled", which
 * costs one extra run (the sync lock keeps the two hosts apart), while an
 * unreadable open-vault file means "this vault is open", so the runner does
 * not start during Obsidian startup before the plugin has loaded. The sync
 * lock still serialises the two hosts if either answer is ever wrong.
 */
import { asArray, asRecord } from '../src/json';
import { nodeFs, nodeOs, nodePath, nodeProcess } from '../src/nodeRuntime';

/** Obsidian's own profile folder, which holds `obsidian.json`. */
function obsidianUserDataDir(): string {
	const roaming = nodeProcess.env.APPDATA ?? nodePath.join(nodeOs.homedir(), 'AppData', 'Roaming');
	return nodePath.join(roaming, 'obsidian');
}

/** Windows paths compare case-insensitively and without a trailing separator. */
function comparablePath(value: string): string {
	const resolved = nodePath.resolve(value).replace(/[\\/]+$/, '');
	return nodeProcess.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

/** True when the vault's enabled-plugin list names `lifeline`. */
function isPluginEnabled(vaultPath: string, configDir: string): boolean {
	try {
		const file = nodePath.join(vaultPath, configDir, 'community-plugins.json');
		const enabled = asArray(JSON.parse(nodeFs.readFileSync(file, 'utf8')));
		return enabled !== null && enabled.some((entry) => entry === 'lifeline');
	} catch {
		return false;
	}
}

/**
 * Whether Obsidian marks this vault as open: true, false, or null when the
 * answer cannot be read (no profile file, or a format without open windows).
 * Null means "assume it is open", which preserves the skip.
 */
function isVaultOpen(vaultPath: string): boolean | null {
	try {
		const file = nodePath.join(obsidianUserDataDir(), 'obsidian.json');
		const profile = asRecord(JSON.parse(nodeFs.readFileSync(file, 'utf8')));
		const vaults = profile ? asRecord(profile.vaults) : null;
		if (!vaults) return null;
		const target = comparablePath(vaultPath);
		let sawOpenVault = false;
		let ours = false;
		for (const value of Object.values(vaults)) {
			const vault = asRecord(value);
			if (!vault || vault.open !== true) continue;
			sawOpenVault = true;
			const path = typeof vault.path === 'string' ? vault.path : '';
			if (path && comparablePath(path) === target) ours = true;
		}
		// No window is marked open: either Obsidian is mid-start, or the format
		// changed. Either way this file cannot prove our vault is elsewhere.
		return sawOpenVault ? ours : null;
	} catch {
		return null;
	}
}

/**
 * True when this vault is covered by a running plugin: Lifeline is enabled
 * there and Obsidian has the vault open. Only meaningful while Obsidian is
 * running; callers check `isObsidianRunning()` first.
 */
export function isLifelineLoaded(vaultPath: string, configDir: string): boolean {
	if (!isPluginEnabled(vaultPath, configDir)) return false;
	return isVaultOpen(vaultPath) !== false;
}
