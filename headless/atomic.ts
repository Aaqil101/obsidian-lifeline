/**
 * Atomic text writes for files the runner owns outside the vault: config,
 * credentials, and any file where a half-written version would be worse than
 * a missing one. Same-directory temporary file, then rename.
 */
import { closeSync, mkdirSync, openSync, renameSync, writeSync } from 'node:fs';
import path from 'node:path';

export function writeFileAtomic(fullPath: string, data: string): void {
	mkdirSync(path.dirname(fullPath), { recursive: true });
	const temp = `${fullPath}.tmp-${process.pid}-${Date.now()}`;
	const fd = openSync(temp, 'w');
	try {
		writeSync(fd, data);
	} finally {
		closeSync(fd);
	}
	renameSync(temp, fullPath);
}
