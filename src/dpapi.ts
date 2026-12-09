/**
 * Windows DPAPI helpers shared by the plugin's runner export and the runner.
 *
 * The plaintext goes to PowerShell 5.1 over standard input, never as a
 * command-line argument or environment variable. The ciphertext is the
 * `ConvertFrom-SecureString` output, which DPAPI binds to the current Windows
 * user. There is no plaintext or cross-user fallback.
 *
 * The plugin is desktop-only and already uses Node's `http` module for its
 * loopback OAuth flow, so `child_process` is available in the same context.
 */
import { nodeChild, nodePath, nodeProcess } from './nodeRuntime';

export class DpapiError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'DpapiError';
	}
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

/**
 * Windows PowerShell 5.1 chokes on the PowerShell 7 module paths inherited
 * from an Obsidian or pwsh parent ("module could not be loaded"). Give it
 * only its own module folders.
 */
function powershell(script: string, input: string): string {
	if (nodeProcess.platform !== 'win32') {
		throw new DpapiError('Windows DPAPI is only available on Windows.');
	}
	const systemRoot = nodeProcess.env.SystemRoot ?? 'C:\\Windows';
	const programFiles = nodeProcess.env.ProgramFiles ?? 'C:\\Program Files';
	const psModulePath = [
		nodePath.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'Modules'),
		nodePath.join(programFiles, 'WindowsPowerShell', 'Modules'),
	].join(';');
	const result = nodeChild.spawnSync(
		'powershell.exe',
		['-NoProfile', '-NonInteractive', '-Command', script],
		{
			input,
			encoding: 'utf8',
			windowsHide: true,
			env: { ...nodeProcess.env, PSModulePath: psModulePath },
		},
	);
	if (result.error) {
		throw new DpapiError(`Could not start PowerShell for DPAPI: ${result.error.message}`);
	}
	if (result.status !== 0) {
		const detail = (result.stderr ?? '').trim() || `exit code ${result.status}`;
		throw new DpapiError(`DPAPI failed: ${detail}`);
	}
	return result.stdout.trim();
}

/** Encrypt a UTF-8 string for the current Windows user. */
export function encryptDpapi(plain: string): string {
	return powershell(ENCRYPT_SCRIPT, plain);
}

/** Decrypt a blob produced by `encryptDpapi`. */
export function decryptDpapi(cipher: string): string {
	return powershell(DECRYPT_SCRIPT, cipher);
}
