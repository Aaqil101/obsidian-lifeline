/**
 * CLI output. The runner is a terminal program, so stdout is its user
 * interface. Writing the line directly keeps the Obsidian console rule (which
 * expects plugin logging to use warn, error, or debug) out of the Node shim.
 */
import { nodeProcess } from '../src/nodeRuntime';

/** Write one line to stdout, like console.log. */
export function writeOut(message: string): void {
	nodeProcess.stdout.write(`${message}\n`);
}
