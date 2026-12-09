/**
 * Windows process checks. The runner must never write while Obsidian is open:
 * the plugin's own poll owns the vault then, and two writers would race.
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
