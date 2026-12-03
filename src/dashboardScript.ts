/**
 * Scripts-folder helpers and retired dashboard asset names.
 *
 * The dashboard is native now, so the generated `lifeline-dashboard.js` and
 * `lifeline-dashboard.css` are no longer written. The names stay here so sync
 * and the migration can delete copies left by older builds. The five note-view
 * scripts still share `normalizeScriptsFolder` until their own native move.
 */

/** Retired generated dashboard script, still swept from old folders. */
export const DASHBOARD_SCRIPT_FILE = 'lifeline-dashboard.js';

/** Retired generated dashboard stylesheet, still swept from old folders. */
export const DASHBOARD_STYLESHEET_FILE = 'lifeline-dashboard.css';

/**
 * Normalize a user-entered scripts folder: forward slashes, no duplicate or
 * edge slashes, trimmed. Empty (or slash-only) input stays '', meaning
 * unset: sync refuses to write scripts until a folder is chosen.
 */
export function normalizeScriptsFolder(folder: string): string {
	return folder
		.trim()
		.replace(/\\/g, '/')
		.replace(/\/+/g, '/')
		.replace(/^\/+|\/+$/g, '');
}

/** Vault path of the retired dashboard script, for cleanup. */
export function dashboardScriptPath(folder: string): string {
	return `${normalizeScriptsFolder(folder)}/${DASHBOARD_SCRIPT_FILE}`;
}
