import { execFileSync } from 'child_process';
import { existsSync, readFileSync, writeFileSync } from 'fs';

const targetVersion = process.env.npm_package_version;
if (!targetVersion) throw new Error('Run this through "npm version".');

const manifestPath = 'manifest.json';
const versionsPath = 'versions.json';
const seeds = [
	{ template: 'changelog/TEMPLATE.md', target: `changelog/${targetVersion}.md` },
	{ template: 'changelog/TEMPLATE-runner.md', target: `changelog/runner-${targetVersion}.md` },
];

// read minAppVersion from manifest.json and bump version to target version
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const { minAppVersion } = manifest;
manifest.version = targetVersion;
writeFileSync(manifestPath, JSON.stringify(manifest, null, '\t'));

// update versions.json with target version and minAppVersion from manifest.json
// but only if the target version is not already in versions.json
const versions = JSON.parse(readFileSync(versionsPath, 'utf8'));
if (!(targetVersion in versions)) {
	versions[targetVersion] = minAppVersion;
	writeFileSync(versionsPath, JSON.stringify(versions, null, '\t'));
}

// seed both release notes so the tag always has files, then let the release
// workflow reject them if the TODO marker was never replaced
for (const { template, target } of seeds) {
	if (existsSync(target)) continue;
	if (!existsSync(template)) {
		throw new Error(`Missing ${template}; cannot seed ${target}.`);
	}
	const body = readFileSync(template, 'utf8').replaceAll('{{version}}', targetVersion);
	writeFileSync(target, body);
}

// staging lives here because package.json cannot interpolate the version
// cross-platform
execFileSync(
	'git',
	['add', manifestPath, versionsPath, ...seeds.map((seed) => seed.target)],
	{ stdio: 'inherit' },
);
