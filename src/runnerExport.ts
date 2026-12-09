/**
 * Explicit export of the plugin's OAuth client to the standalone runner.
 *
 * The plugin reads its own keychain values (`app.secretStorage`), encrypts the
 * client ID and secret with Windows DPAPI, and writes `client-import.dat` into
 * the runner's folder. The runner consumes and deletes it after a successful
 * login. The refresh token is deliberately not exported: each host keeps its
 * own, so rotating or revoking one cannot break the other.
 *
 * This is an explicit command, not a background copy. The runner never reads
 * Obsidian's keychain.
 */
import { Platform } from 'obsidian';
import { encryptDpapi } from './dpapi';
import type LifelinePlugin from './main';
import { nodeFs, nodeOs, nodePath, nodeProcess } from './nodeRuntime';

export const CLIENT_IMPORT_FILE = 'client-import.dat';

/** The runner's own folder, matching `headless/config.ts`. */
export function runnerAppDir(): string {
	const override = nodeProcess.env.LIFELINE_SYNC_HOME;
	if (override) return nodePath.resolve(override);
	const roaming = nodeProcess.env.APPDATA ?? nodePath.join(nodeOs.homedir(), 'AppData', 'Roaming');
	return nodePath.join(roaming, 'lifeline-sync');
}

/**
 * Encrypt `{ clientId, clientSecret }` and write it atomically. Exported for
 * tests and for a future settings button; no plugin code depends on it yet.
 */
export function writeClientImport(clientId: string, clientSecret: string): string {
	const payload = JSON.stringify({ clientId, clientSecret });
	const cipher = encryptDpapi(payload);
	const dir = runnerAppDir();
	const file = nodePath.join(dir, CLIENT_IMPORT_FILE);
	nodeFs.mkdirSync(dir, { recursive: true });
	const temp = `${file}.tmp-${nodeProcess.pid}-${Date.now()}`;
	nodeFs.writeFileSync(temp, `${cipher}\n`, { mode: 0o600 });
	nodeFs.renameSync(temp, file);
	return file;
}

/**
 * Read the client credentials from the plugin keychain and export them for the
 * runner. Throws a user-facing message when the values are not configured or
 * DPAPI is unavailable. Returns a Notice-ready message, never a secret.
 */
export function exportRunnerClient(plugin: LifelinePlugin): string {
	if (!Platform.isWin) {
		throw new Error('The background runner export uses Windows DPAPI.');
	}
	const clientIdName = plugin.settings.clientIdName;
	const clientSecretName = plugin.settings.clientSecretName;
	if (!clientIdName || !clientSecretName) {
		throw new Error('Set the OAuth client ID and secret in Lifeline settings first.');
	}
	const clientId = plugin.app.secretStorage.getSecret(clientIdName)?.trim() ?? '';
	const clientSecret = plugin.app.secretStorage.getSecret(clientSecretName)?.trim() ?? '';
	if (!clientId || !clientSecret) {
		throw new Error('The OAuth client ID or secret is missing. Re-enter them in Lifeline settings.');
	}
	const file = writeClientImport(clientId, clientSecret);
	return (
		`OAuth client exported to ${file}. Run "lifeline-sync login" in a terminal; ` +
		'the export is deleted after it succeeds.'
	);
}
