/**
 * Fails when the sponsor URL in src/constants.ts and the manifest fundingUrl
 * drift apart. Lifeline has no test runner, so this stays a dependency-free
 * Node check wired into CI.
 */
import { readFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const constants = readFileSync(new URL('src/constants.ts', root), 'utf8');
const manifest = JSON.parse(readFileSync(new URL('manifest.json', root), 'utf8'));

const match = /export const SPONSOR_URL\s*=\s*['"]([^'"]+)['"]/.exec(constants);
if (!match) {
	console.error('check-funding: could not find SPONSOR_URL in src/constants.ts.');
	process.exit(1);
}
const sponsorUrl = match[1];

const fundingUrls =
	typeof manifest.fundingUrl === 'string'
		? [manifest.fundingUrl]
		: Object.values(manifest.fundingUrl ?? {});

if (!fundingUrls.includes(sponsorUrl)) {
	console.error(
		`check-funding: manifest.json fundingUrl does not include ${sponsorUrl}. ` +
			'Update manifest.json or src/constants.ts so the community listing and the in-app link agree.',
	);
	process.exit(1);
}

console.log(`check-funding: ${sponsorUrl}`);
