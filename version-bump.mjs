import { execFileSync } from 'child_process';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'fs';

const targetVersion = process.env.npm_package_version;
if (!targetVersion) throw new Error('Run this through "npm version".');

const manifestPath = 'manifest.json';
const versionsPath = 'versions.json';
const templatePath = 'changelog/TEMPLATE.md';
const entryPath = `changelog/${targetVersion}.md`;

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

// seed the release notes so the tag always has a file, then let the release
// workflow reject it if the TODO marker was never replaced
if (!existsSync(entryPath)) {
	if (!existsSync(templatePath)) {
		throw new Error(`Missing ${templatePath}; cannot seed ${entryPath}.`);
	}
	copyFileSync(templatePath, entryPath);
}

// staging lives here because package.json cannot interpolate the version
// cross-platform
execFileSync('git', ['add', manifestPath, versionsPath, entryPath], { stdio: 'inherit' });
