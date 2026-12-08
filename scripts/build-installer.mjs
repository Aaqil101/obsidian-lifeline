/**
 * Build the Inno Setup installer for the standalone runner.
 *
 * The setup puts the executables in Program Files and leaves config, logs,
 * and DPAPI credentials in %APPDATA%\lifeline-sync. It is separate from the
 * Obsidian plugin release and is built only when Inno Setup 6.7 or newer is
 * installed (7 is preferred when both are present).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');
const manifest = JSON.parse(readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const version = String(manifest.version);

const required = ['lifeline-sync.exe', 'lifeline-sync-host.exe'].map((name) =>
	path.join(dist, name),
);
for (const file of required) {
	if (!existsSync(file)) {
		console.error(`Missing ${file}. Run "npm run build:cli" first.`);
		process.exit(1);
	}
}

const localPrograms = (version) =>
	process.env.LOCALAPPDATA
		? path.join(process.env.LOCALAPPDATA, 'Programs', `Inno Setup ${version}`, 'ISCC.exe')
		: '';
// Newest first: the wizard background directives need 6.7 or newer.
const iscc = [
	process.env.ISCC,
	'C:\\Program Files\\Inno Setup 7\\ISCC.exe',
	localPrograms(7),
	'C:\\Program Files (x86)\\Inno Setup 6\\ISCC.exe',
	'C:\\Program Files\\Inno Setup 6\\ISCC.exe',
	localPrograms(6),
].find((candidate) => candidate && existsSync(candidate));

if (!iscc) {
	const message =
		'Inno Setup 6.7 or newer not found, so the installer was not built. ' +
		'Install it from https://jrsoftware.org/isinfo.php or set ISCC to ISCC.exe.';
	if (process.env.CI) {
		console.error(message);
		process.exit(1);
	}
	console.warn(message);
	process.exit(0);
}

const iss = path.join(root, 'installer', 'lifeline-sync.iss');
try {
	execFileSync(iscc, [`/DMyAppVersion=${version}`, iss], {
		cwd: root,
		stdio: 'inherit',
	});
} catch (err) {
	console.error(`Installer build failed: ${err instanceof Error ? err.message : String(err)}`);
	process.exit(1);
}

const setup = path.join(dist, `Lifeline-Sync-Setup-${version}.exe`);
if (!existsSync(setup)) {
	console.error(`ISCC finished but ${setup} was not found.`);
	process.exit(1);
}
console.log(`\n${path.basename(setup)} ${(statSync(setup).size / 1_000_000).toFixed(1)} MB`);
