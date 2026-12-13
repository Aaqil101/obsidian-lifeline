/**
 * Windows process checks. The runner must not write while the plugin is polling
 * the same vault, so it asks whether Obsidian.exe is up before checking whether
 * this vault is actually covered by a loaded Lifeline plugin (see
 * `pluginState.ts`). Two writers would race otherwise.
 */
import { nodeChild } from '../src/nodeRuntime';

/** True when any Obsidian.exe is running for the current user session. */
export function isObsidianRunning(): boolean {
	try {
		const output = nodeChild.execFileSync(
			'tasklist.exe',
			['/FI', 'IMAGENAME eq Obsidian.exe', '/NH', '/FO', 'CSV'],
			{ encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] },
		);
		return /obsidian\.exe/i.test(output);
	} catch {
		// An unreadable task list is not evidence Obsidian is running; the lock
		// still protects the vault if it is.
		return false;
	}
}
