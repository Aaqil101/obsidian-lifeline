/**
 * Shared external links. The sponsor URL is mirrored in manifest.json's
 * fundingUrl (checked by scripts/check-funding.mjs) and enabled on the
 * repository through .github/FUNDING.yml, so the in-app link and the community
 * listing point at the same page.
 *
 * Every link here is a static string. Nothing in this file fetches or opens
 * anything by itself; the UI opens a link only after the user selects it.
 */

export const REPO_URL = 'https://github.com/Aaqil101/obsidian-lifeline';
export const SPONSOR_URL = 'https://github.com/sponsors/Aaqil101';
export const ISSUES_URL = `${REPO_URL}/issues`;
export const RELEASES_URL = `${REPO_URL}/releases`;
export const SECURITY_URL = `${REPO_URL}#security--privacy`;
