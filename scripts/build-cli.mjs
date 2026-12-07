/**
 * Build the standalone Windows runner.
 *
 *   1. esbuild bundles `headless/main.ts` to CommonJS, aliasing `obsidian` to
 *      the shim so the shared engine runs on plain Node.
 *   2. `node --build-sea` packs that bundle into one exe with the runtime.
 *   3. Ahk2Exe, when installed, compiles the tray host next to it.
 *
 * The exe embeds the plugin version; `check` and `sync` refuse to run when the
 * vault's manifest.json disagrees, so an old runner never writes against newer
 * settings or state.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import esbuild from 'esbuild';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');
const manifest = JSON.parse(readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const version = String(manifest.version);
const nodeMajor = Number(process.versions.node.split('.')[0]);
if (nodeMajor < 26) {
	console.error(
		`build:cli needs Node 26 or newer for "node --build-sea" (running ${process.versions.node}).`,
	);
	process.exit(1);
}

mkdirSync(dist, { recursive: true });
const bundle = path.join(dist, 'lifeline-sync.cjs');
const exe = path.join(dist, 'lifeline-sync.exe');

await esbuild.build({
	entryPoints: [path.join(root, 'headless', 'main.ts')],
	bundle: true,
	platform: 'node',
	format: 'cjs',
	target: 'node26',
	outfile: bundle,
	alias: {
		obsidian: path.join(root, 'headless', 'obsidianShim.ts'),
	},
	define: {
		__LIFELINE_VERSION__: JSON.stringify(version),
	},
	logLevel: 'info',
});

const seaConfig = {
	main: bundle,
	output: exe,
	disableExperimentalSEAWarning: true,
	useSnapshot: false,
	useCodeCache: false,
};
const seaConfigPath = path.join(dist, 'sea-config.json');
writeFileSync(seaConfigPath, `${JSON.stringify(seaConfig, null, 2)}\n`);
execFileSync(process.execPath, ['--build-sea', seaConfigPath], { stdio: 'inherit' });

function firstExisting(candidates) {
	return candidates.find((candidate) => candidate && existsSync(candidate)) ?? null;
}

const ahk2exe = firstExisting([
	process.env.AHK2EXE,
	'C:\\Program Files\\AutoHotkey\\Compiler\\Ahk2Exe.exe',
	'C:\\Program Files\\AutoHotkey\\v2\\Compiler\\Ahk2Exe.exe',
	'C:\\Program Files (x86)\\AutoHotkey\\Compiler\\Ahk2Exe.exe',
]);
const ahkBase = firstExisting([
	process.env.AHK_BASE,
	'C:\\Program Files\\AutoHotkey\\v2\\AutoHotkey64.exe',
	'C:\\Program Files\\AutoHotkey\\v2\\AutoHotkey32.exe',
	'C:\\Program Files\\AutoHotkey\\AutoHotkey64.exe',
]);

if (ahk2exe) {
	const hostExe = path.join(dist, 'lifeline-sync-host.exe');
	const icon = path.join(root, 'assets', 'lifeline.ico');
	const args = [
		'/in',
		path.join(root, 'scripts', 'lifeline-host.ahk'),
		'/out',
		hostExe,
		'/silent',
	];
	if (existsSync(icon)) args.push('/icon', icon);
	if (ahkBase) args.push('/base', ahkBase);
	try {
		execFileSync(ahk2exe, args, { stdio: 'inherit' });
		console.log(`Compiled tray host: ${hostExe}`);
	} catch (err) {
		console.warn(`Could not compile the AHK tray host: ${err.message}`);
	}
} else {
	console.warn(
		'Ahk2Exe not found, so the tray host was not compiled. Install the AutoHotkey compiler ' +
			'(a separate download from the AutoHotkey installer) or set AHK2EXE to Ahk2Exe.exe.',
	);
}

const size = (file) =>
	existsSync(file) ? `${(statSync(file).size / 1_000_000).toFixed(1)} MB` : 'missing';
console.log(`\nlifeline-sync.exe ${size(exe)} (version ${version})`);
console.log(`lifeline-sync.cjs ${size(bundle)}`);
