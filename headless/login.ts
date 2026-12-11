/**
 * One-time OAuth login for the runner, run from a terminal.
 *
 * A GUI process has no stdin for the client secret, so login deliberately
 * stays a console command: loopback listener, browser consent, secret typed
 * with echo off, then DPAPI storage. The plugin's keychain is never read.
 */
import { buildAuthUrl, exchangeAuthorizationCode } from '../src/oauth';
import { nodeChild, nodeFs, nodePath, nodeProcess, nodeTimers } from '../src/nodeRuntime';
import { nodeHttp, nodeReadline, type LoopbackServer } from './nodeLogin';
import { writeOut } from './output';
import {
	ConfigError,
	findPluginDir,
	loadConfig,
	resolvePluginDir,
	saveConfig,
	type RunnerConfig,
} from './config';
import {
	clearClientImport,
	hasCredentials,
	readClientImport,
	readCredentials,
	writeCredentials,
	type ImportedClient,
} from './credentials';

const FLOW_TIMEOUT_MS = 5 * 60_000;

async function promptText(question: string): Promise<string> {
	const rl = nodeReadline.createInterface({ input: nodeProcess.stdin, output: nodeProcess.stdout });
	try {
		return (await rl.question(question)).trim();
	} finally {
		rl.close();
	}
}

/** Console prompt that prints stars instead of the typed secret. */
function promptHidden(question: string): Promise<string> {
	const stdin = nodeProcess.stdin;
	if (!stdin.isTTY) return promptText(question);
	return new Promise((resolve, reject) => {
		nodeProcess.stdout.write(question);
		stdin.setRawMode(true);
		stdin.resume();
		stdin.setEncoding('utf8');
		let value = '';
		const cleanup = (): void => {
			stdin.setRawMode(false);
			stdin.pause();
			stdin.off('data', onData);
		};
		const onData = (chunk: string): void => {
			for (const ch of chunk) {
				if (ch === '\r' || ch === '\n') {
					cleanup();
					nodeProcess.stdout.write('\n');
					resolve(value);
					return;
				}
				if (ch === '\u0003') {
					cleanup();
					nodeProcess.stdout.write('\n');
					reject(new Error('Cancelled.'));
					return;
				}
				if (ch === '\u007f' || ch === '\b') {
					if (value) {
						value = value.slice(0, -1);
						nodeProcess.stdout.write('\b \b');
					}
					continue;
				}
				value += ch;
				nodeProcess.stdout.write('*');
			}
		};
		stdin.on('data', onData);
	});
}

function openBrowser(url: string): void {
	try {
		// explorer.exe hands the URL to the default browser without going
		// through cmd.exe, whose `&` handling would truncate the query string.
		nodeChild.spawn('explorer.exe', [url], {
			detached: true,
			stdio: 'ignore',
			windowsHide: true,
		}).unref();
	} catch {
		// The URL is printed as well, so opening the browser is a convenience.
	}
}

/** Loopback consent: resolve with the refresh token Google returns. */
function authorize(clientId: string, clientSecret: string): Promise<string> {
	return new Promise((resolve, reject) => {
		let settled = false;
		let redirectUri = '';
		let timer: unknown = null;
		let server: LoopbackServer | null = null;
		const finish = (fn: () => void): void => {
			if (settled) return;
			settled = true;
			if (timer) nodeTimers.clearTimeout(timer);
			if (server) {
				server.close();
				server = null;
			}
			fn();
		};

		server = nodeHttp.createServer((req, res) => {
			const url = new URL(req.url ?? '/', 'http://127.0.0.1');
			if (url.pathname !== '/callback') {
				res.writeHead(404);
				res.end('Not found');
				return;
			}
			const error = url.searchParams.get('error');
			const code = url.searchParams.get('code');
			const ok = !error && !!code;
			res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
			res.end(
				ok
					? '<h2>Lifeline is connected</h2><p>You can close this tab and return to the terminal.</p>'
					: '<h2>Authorization failed</h2><p>You can close this tab and try again.</p>',
			);
			if (!ok || !code) {
				finish(() =>
					reject(
						new ConfigError(
							error ? `Google denied the request: ${error}` : 'No authorization code returned.',
						),
					),
				);
				return;
			}
			exchangeAuthorizationCode({ clientId, clientSecret }, { code, redirectUri }).then(
				(refreshToken) => finish(() => resolve(refreshToken)),
				(err: unknown) => finish(() => reject(err instanceof Error ? err : new Error(String(err)))),
			);
		});

		server.on('error', (err: Error) => {
			finish(() => reject(new ConfigError(`Could not start the local redirect server: ${err.message}`)));
		});

		server.listen(0, '127.0.0.1', () => {
			const address = server?.address();
			if (!address || typeof address === 'string') {
				finish(() => reject(new ConfigError('Could not determine the local redirect port.')));
				return;
			}
			redirectUri = `http://127.0.0.1:${address.port}/callback`;
			const authUrl = buildAuthUrl(clientId, redirectUri);
			writeOut('Opening your browser. If it does not open, visit:\n');
			writeOut(`  ${authUrl}\n`);
			openBrowser(authUrl);
			timer = nodeTimers.setTimeout(
				() => finish(() => reject(new ConfigError('Authorization timed out after 5 minutes.'))),
				FLOW_TIMEOUT_MS,
			);
		});
	});
}

export interface LoginOptions {
	/** Vault path from `--vault`; otherwise the stored one or a prompt. */
	vaultPath?: string;
	/** Plugin folder from `--plugin-dir` when the vault uses a custom config dir. */
	pluginDir?: string;
}

export async function runLogin(options: LoginOptions = {}): Promise<void> {
	let existing: RunnerConfig | null = null;
	try {
		existing = loadConfig();
	} catch {
		// A missing or unreadable config is what login is for.
	}

	// A client-import.dat from an earlier build carries only the client ID and
	// secret. Use it when present, but never let a broken file block the prompts.
	let imported: ImportedClient | null = null;
	try {
		imported = readClientImport();
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		console.warn(`Ignoring client-import.dat: ${message}`);
		clearClientImport();
	}

	const vaultAnswer =
		options.vaultPath ??
		existing?.vaultPath ??
		(await promptText('Vault path (the folder containing your Obsidian config folder): '));
	const vaultPath = nodePath.resolve(vaultAnswer.trim() || '.');
	if (!nodeFs.existsSync(vaultPath)) {
		throw new ConfigError(`Vault not found: ${vaultPath}`);
	}
	const pluginDir = options.pluginDir ?? existing?.pluginDir ?? findPluginDir(vaultPath);
	const customPluginDir = pluginDir ? nodePath.resolve(pluginDir) : null;
	if (!customPluginDir) {
		throw new ConfigError(
			`${vaultPath} does not contain the Lifeline plugin. Install it, or pass --plugin-dir ` +
				'pointing at its plugins/lifeline folder.',
		);
	}
	if (!nodeFs.existsSync(nodePath.join(customPluginDir, 'manifest.json'))) {
		throw new ConfigError(`No manifest.json in ${customPluginDir}. Is the plugin installed there?`);
	}

	const clientId =
		imported?.clientId ||
		existing?.clientId ||
		(await promptText('OAuth client ID (from Google Cloud): '));
	if (!clientId) throw new ConfigError('An OAuth client ID is required.');

	// Reuse the stored secret only while the client id is unchanged.
	let clientSecret = imported?.clientSecret ?? '';
	if (!clientSecret && existing?.clientId === clientId && hasCredentials()) {
		try {
			clientSecret = readCredentials()?.clientSecret ?? '';
		} catch {
			// A corrupt store is replaced by the prompt below.
		}
	}
	if (!clientSecret) {
		clientSecret = await promptHidden('OAuth client secret (input hidden): ');
	}
	if (!clientSecret) throw new ConfigError('An OAuth client secret is required.');

	saveConfig({
		vaultPath,
		clientId,
		pluginDir: customPluginDir,
		logPath: existing?.logPath,
		skipWhenObsidianRuns: existing?.skipWhenObsidianRuns,
	});

	if (imported) writeOut('Using the OAuth client from client-import.dat.');

	writeOut(`\nVault: ${vaultPath}`);
	writeOut(`Plugin folder: ${resolvePluginDir({ vaultPath, clientId, pluginDir: customPluginDir })}\n`);

	const refreshToken = await authorize(clientId, clientSecret);
	writeCredentials({ clientSecret, refreshToken });
	clearClientImport();

	writeOut('Connected. Credentials are encrypted with Windows DPAPI for this user.');
	writeOut('Next: run "lifeline-sync check", then install the logon task.');
}
