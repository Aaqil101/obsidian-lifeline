/**
 * DPAPI-backed credential storage for the runner.
 *
 * `credentials.dat` holds one JSON object (`clientSecret` and `refreshToken`)
 * encrypted with Windows DPAPI in the CurrentUser scope. `client-import.dat`
 * holds a client ID and secret that the plugin exported; `login` consumes it
 * and deletes it after its own consent succeeds.
 *
 * Both use the shared helper in `src/dpapi.ts`, with the plaintext passed over
 * standard input. There is no plaintext fallback: if DPAPI is unavailable,
 * login fails.
 *
 * These credentials are the runner's own. The runner never reads Obsidian's
 * keychain; only the plugin's explicit export command does that.
 */
import { decryptDpapi, encryptDpapi } from '../src/dpapi';
import { nodeFs, nodePath } from '../src/nodeRuntime';
import { ConfigError, appDir, credentialsPath } from './config';
import { writeFileAtomic } from './atomic';

export interface StoredCredentials {
	clientSecret: string;
	refreshToken: string;
}

/** The client credentials the plugin can export for the runner. */
export interface ImportedClient {
	clientId: string;
	clientSecret: string;
}

/** Must match `CLIENT_IMPORT_FILE` in `src/runnerExport.ts`. */
export const CLIENT_IMPORT_FILE = 'client-import.dat';

function asConfigError(err: unknown): ConfigError {
	if (err instanceof ConfigError) return err;
	return new ConfigError(err instanceof Error ? err.message : String(err));
}

export function clientImportPath(): string {
	return nodePath.join(appDir(), CLIENT_IMPORT_FILE);
}

/** Whether a credentials file exists. Does not prove it can be decrypted. */
export function hasCredentials(): boolean {
	return nodeFs.existsSync(credentialsPath());
}

/**
 * Decrypt the stored credentials. Returns null when no file exists; throws
 * ConfigError when the file exists but cannot be decrypted or parsed, because
 * that is a state the user must fix, not a fresh install.
 */
export function readCredentials(): StoredCredentials | null {
	const file = credentialsPath();
	if (!nodeFs.existsSync(file)) return null;
	let plain: string;
	try {
		plain = decryptDpapi(nodeFs.readFileSync(file, 'utf8'));
	} catch (err) {
		throw asConfigError(err);
	}
	let parsed: unknown;
	try {
		parsed = JSON.parse(plain);
	} catch {
		throw new ConfigError('Could not read credentials.dat. Run "lifeline-sync login" again.');
	}
	if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
		throw new ConfigError('Could not read credentials.dat. Run "lifeline-sync login" again.');
	}
	const record = parsed as Record<string, unknown>;
	const clientSecret = typeof record.clientSecret === 'string' ? record.clientSecret : '';
	const refreshToken = typeof record.refreshToken === 'string' ? record.refreshToken : '';
	if (!clientSecret || !refreshToken) {
		throw new ConfigError('credentials.dat is incomplete. Run "lifeline-sync login" again.');
	}
	return { clientSecret, refreshToken };
}

/** Encrypt and write both secrets as one DPAPI blob. */
export function writeCredentials(credentials: StoredCredentials): void {
	const plain = JSON.stringify(credentials);
	let cipher: string;
	try {
		cipher = encryptDpapi(plain);
	} catch (err) {
		throw asConfigError(err);
	}
	writeFileAtomic(credentialsPath(), `${cipher}\n`);
}

/**
 * Read the plugin's exported client credentials. Returns null when no export
 * exists. A file that exists but cannot be decrypted or parsed is a user-fixable
 * error, reported as ConfigError so `login` can fall back to prompts.
 */
export function readClientImport(): ImportedClient | null {
	const file = clientImportPath();
	if (!nodeFs.existsSync(file)) return null;
	let plain: string;
	try {
		plain = decryptDpapi(nodeFs.readFileSync(file, 'utf8'));
	} catch (err) {
		throw asConfigError(err);
	}
	let parsed: unknown;
	try {
		parsed = JSON.parse(plain);
	} catch {
		throw new ConfigError('Could not read client-import.dat. Export it again from Obsidian.');
	}
	if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
		throw new ConfigError('Could not read client-import.dat. Export it again from Obsidian.');
	}
	const record = parsed as Record<string, unknown>;
	const clientId = typeof record.clientId === 'string' ? record.clientId : '';
	const clientSecret = typeof record.clientSecret === 'string' ? record.clientSecret : '';
	if (!clientId || !clientSecret) {
		throw new ConfigError('client-import.dat is incomplete. Export it again from Obsidian.');
	}
	return { clientId, clientSecret };
}

/** Remove a consumed or unusable export. Never throws. */
export function clearClientImport(): void {
	const file = clientImportPath();
	try {
		if (nodeFs.existsSync(file)) nodeFs.rmSync(file, { force: true });
	} catch {
		// A leftover import only means the next login can try it again.
	}
}
