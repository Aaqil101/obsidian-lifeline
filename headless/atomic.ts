/**
 * Atomic text writes for files the runner owns outside the vault: config,
 * credentials, and any file where a half-written version would be worse than
 * a missing one. Same-directory temporary file, then rename.
 */
import { nodeFs, nodePath, nodeProcess } from '../src/nodeRuntime';

export function writeFileAtomic(fullPath: string, data: string): void {
	nodeFs.mkdirSync(nodePath.dirname(fullPath), { recursive: true });
	const temp = `${fullPath}.tmp-${nodeProcess.pid}-${Date.now()}`;
	const fd = nodeFs.openSync(temp, 'w');
	try {
		nodeFs.writeSync(fd, data);
	} finally {
		nodeFs.closeSync(fd);
	}
	nodeFs.renameSync(temp, fullPath);
}
