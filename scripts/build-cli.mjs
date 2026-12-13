/**
 * Build the standalone Windows runner and its tray host.
 *
 *   1. esbuild bundles `headless/main.ts` to CommonJS, aliasing `obsidian` to
 *      the shim so the shared engine runs on plain Node.
 *   2. `node --build-sea` packs that bundle into one exe with the runtime.
 *   3. rcedit sets the console exe icon and version info when available.
 *   4. `dotnet publish` builds the WPF tray host as one self-contained exe,
 *      so a user needs no .NET runtime and no extra toolchain.
 *
 * The exe embeds the plugin version; `check` and `sync` refuse to run when the
 * vault's manifest.json disagrees, so an old runner never writes against newer
 * settings or state.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import esbuild from 'esbuild';
import { rcedit } from 'rcedit';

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
const runnerIcon = path.join(root, 'assets', 'lifeline-sync.ico');

await esbuild.build({
	entryPoints: [path.join(root, 'headless', 'main.ts')],
	bundle: true,
	platform: 'node',
	format: 'cjs',
	target: 'node26',
	// esbuild 0.25 does not list this subpath among Node's built-ins.
	external: ['readline/promises'],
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

// rcedit edits the final PE resources. The embedded SEA blob is left intact,
// but keep this non-fatal so a non-Windows build without Wine still produces
// a working exe with the default Node icon.
async function applyIconAndVersion(target, iconFile) {
	const options = {
		icon: iconFile,
		'file-version': version,
		'product-version': version,
		'version-string': {
			ProductName: 'Lifeline Sync',
			FileDescription: 'Lifeline background sync runner',
			CompanyName: 'Aaqil101',
			LegalCopyright: 'Copyright (C) 2026 Aaqil101',
			OriginalFilename: 'lifeline-sync.exe',
		},
	};
	// A fresh 100 MB exe is often held open for a moment by Defender's scan.
	for (let attempt = 1; attempt <= 5; attempt += 1) {
		try {
			await rcedit(target, options);
			return;
		} catch (err) {
			if (attempt === 5) throw err;
			await new Promise((resolve) => setTimeout(resolve, 1500));
		}
	}
}

if (existsSync(runnerIcon)) {
	try {
		await applyIconAndVersion(exe, runnerIcon);
		console.log(`Applied icon and version info: ${exe}`);
	} catch (err) {
		console.warn(`Could not apply the exe icon and version info: ${err.message}`);
	}
}

// The tray host is a WPF app. Publish it self-contained so the setup carries
// its own runtime: no .NET install, just the exe.
const hostProject = path.join(root, 'host', 'Lifeline.Host.csproj');
const hostOut = path.join(dist, 'host-publish');
const hostExe = path.join(hostOut, 'lifeline-sync-host.exe');
try {
	rmSync(hostOut, { recursive: true, force: true });
	execFileSync(
		'dotnet',
		[
			'publish',
			hostProject,
			'-c',
			'Release',
			'-r',
			'win-x64',
			'--self-contained',
			'true',
			'-p:PublishSingleFile=true',
			'-p:EnableCompressionInSingleFile=true',
			'-p:IncludeAllContentForSelfExtract=true',
			'-p:DebugType=none',
			`-p:Version=${version}`,
			'-o',
			hostOut,
		],
		{ stdio: 'inherit' },
	);
	copyFileSync(hostExe, path.join(dist, 'lifeline-sync-host.exe'));
} catch (err) {
	console.error(
		'Could not build the WPF tray host. Install the .NET 10 SDK ' +
			'(https://dotnet.microsoft.com/download) and run "npm run build:cli" again.\n' +
			(err instanceof Error ? err.message : String(err)),
	);
	process.exit(1);
} finally {
	rmSync(hostOut, { recursive: true, force: true });
}

const size = (file) =>
	existsSync(file) ? `${(statSync(file).size / 1_000_000).toFixed(1)} MB` : 'missing';
console.log(`\nlifeline-sync.exe ${size(exe)} (version ${version})`);
console.log(`lifeline-sync.cjs ${size(bundle)}`);
console.log(`lifeline-sync-host.exe ${size(path.join(dist, 'lifeline-sync-host.exe'))}`);
