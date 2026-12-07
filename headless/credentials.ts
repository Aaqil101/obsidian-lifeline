/**
 * DPAPI-backed credential storage for the runner.
 *
 * `credentials.dat` holds one JSON object (`clientSecret` and `refreshToken`)
 * encrypted with Windows DPAPI in the CurrentUser scope. The ciphertext is
 * produced and consumed by PowerShell 5.1, with the plaintext passed over
 * standard input so it never appears on a command line or in a process list.
 * There is no plaintext fallback: if DPAPI is unavailable, login fails.
 *
 * These credentials are the runner's own. The plugin's Obsidian keychain is
 * never read, copied, or touched.
 */
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { ConfigError, credentialsPath } from './config';
import { writeFileAtomic } from './atomic';

export interface StoredCredentials {
	clientSecret: string;
	refreshToken: string;
}

const ENCRYPT_SCRIPT = [
	"$ErrorActionPreference = 'Stop'",
	'$plain = [Console]::In.ReadToEnd()',
	'$secure = ConvertTo-SecureString -String $plain -AsPlainText -Force',
	'ConvertFrom-SecureString -SecureString $secure',
].join('; ');

const DECRYPT_SCRIPT = [
	"$ErrorActionPreference = 'Stop'",
	'$cipher = [Console]::In.ReadToEnd().Trim()',
	'$secure = ConvertTo-SecureString -String $cipher',
	'$bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)',
	'try { [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) } finally { [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }',
].join('; ');

function powershell(script: string, input: string): string {
	if (process.platform !== 'win32') {
		throw new ConfigError('Credential encryption uses Windows DPAPI, so the runner needs Windows.');
	}
	// Windows PowerShell 5.1 chokes on the PowerShell 7 module paths inherited
	// from an Obsidian or pwsh parent ("module could not be loaded"). Give it
	// only its own module folders.
	const systemRoot = process.env.SystemRoot ?? 'C:\\Windows';
	const programFiles = process.env.ProgramFiles ?? 'C:\\Program Files';
	const psModulePath = [
		path.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'Modules'),
		path.join(programFiles, 'WindowsPowerShell', 'Modules'),
	].join(';');
	const result = spawnSync(
		'powershell.exe',
		['-NoProfile', '-NonInteractive', '-Command', script],
		{
			input,
			encoding: 'utf8',
			windowsHide: true,
			env: { ...process.env, PSModulePath: psModulePath },
		},
	);
	if (result.error) {
		throw new ConfigError(`Could not start PowerShell for DPAPI: ${result.error.message}`);
	}
	if (result.status !== 0) {
		const detail = (result.stderr ?? '').trim() || `exit code ${result.status}`;
		throw new ConfigError(`DPAPI failed: ${detail}. Run "lifeline-sync login" again.`);
	}
	return result.stdout.trim();
}

/** Whether a credentials file exists. Does not prove it can be decrypted. */
export function hasCredentials(): boolean {
	return existsSync(credentialsPath());
}

/**
 * Decrypt the stored credentials. Returns null when no file exists; throws
 * ConfigError when the file exists but cannot be decrypted or parsed, because
 * that is a state the user must fix, not a fresh install.
 */
export function readCredentials(): StoredCredentials | null {
	const file = credentialsPath();
	if (!existsSync(file)) return null;
	const plain = powershell(DECRYPT_SCRIPT, readFileSync(file, 'utf8'));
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
	const cipher = powershell(ENCRYPT_SCRIPT, plain);
	writeFileAtomic(credentialsPath(), `${cipher}\n`);
}
