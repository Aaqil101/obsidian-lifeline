/**
 * Typed facade over the Node built-ins the plugin export and the standalone
 * runner use.
 *
 * Some lint environments do not load `@types/node`, which turns every Node
 * import into an unresolved `any`. The modules are imported once here and cast
 * through `unknown` to the small structural interfaces below, so call sites
 * keep full types in every environment. `src/auth.ts` uses the same pattern
 * for its loopback HTTP server.
 */
import * as builtinChild from 'child_process';
import * as builtinFs from 'fs';
import * as builtinOs from 'os';
import * as builtinPath from 'path';
import builtinProcess from 'process';
import * as builtinTimers from 'timers';
import * as builtinVm from 'vm';

export interface DirentLike {
	readonly name: string;
	isDirectory(): boolean;
	isFile(): boolean;
}

export interface StatsLike {
	readonly size: number;
	isDirectory(): boolean;
	isFile(): boolean;
}

export interface FsFacade {
	appendFileSync(file: string, data: string, encoding?: string): void;
	closeSync(fd: number): void;
	existsSync(file: string): boolean;
	mkdirSync(dir: string, options?: { recursive?: boolean }): void;
	openSync(file: string, flags: string): number;
	readFileSync(file: string, encoding: 'utf8'): string;
	readFileSync(file: string): Uint8Array;
	readdirSync(dir: string, options: { withFileTypes: true }): DirentLike[];
	renameSync(from: string, to: string): void;
	rmSync(target: string, options?: { force?: boolean }): void;
	statSync(file: string): StatsLike;
	writeFileSync(file: string, data: string | Uint8Array, options?: { mode?: number }): void;
	writeSync(fd: number, data: string): void;
}

export interface PathFacade {
	readonly sep: string;
	basename(value: string): string;
	dirname(value: string): string;
	isAbsolute(value: string): boolean;
	join(...parts: string[]): string;
	relative(from: string, to: string): string;
	resolve(...parts: string[]): string;
}

export interface OsFacade {
	homedir(): string;
}

export interface ReadableStdin {
	readonly isTTY?: boolean;
	setRawMode(mode: boolean): void;
	resume(): void;
	pause(): void;
	setEncoding(encoding: string): void;
	on(event: 'data', handler: (chunk: string) => void): void;
	off(event: 'data', handler: (chunk: string) => void): void;
}

export interface WritableStream {
	write(text: string): void;
}

export interface ProcessFacade {
	readonly env: Record<string, string | undefined>;
	readonly pid: number;
	readonly platform: string;
	readonly argv: string[];
	readonly stdin: ReadableStdin;
	readonly stdout: WritableStream;
	readonly stderr: WritableStream;
	exitCode: number | undefined;
}

export interface SpawnSyncResult {
	readonly error?: { readonly message: string };
	readonly status: number | null;
	readonly stderr?: string | null;
	readonly stdout: string;
}

export interface SpawnSyncOptions {
	input?: string;
	encoding?: 'utf8';
	windowsHide?: boolean;
	env?: Record<string, string | undefined>;
}

export interface SpawnedProcess {
	unref(): void;
}

export interface SpawnOptions {
	detached?: boolean;
	stdio?: 'ignore' | 'inherit' | 'pipe';
	windowsHide?: boolean;
}

export interface ExecFileSyncOptions {
	encoding?: 'utf8';
	windowsHide?: boolean;
	stdio?: 'ignore' | 'inherit' | 'pipe' | Array<'ignore' | 'inherit' | 'pipe'>;
}

export interface TimersFacade {
	setTimeout(handler: () => void, ms?: number): unknown;
	clearTimeout(handle: unknown): void;
}

export interface VmFacade {
	runInThisContext(code: string): unknown;
}

export interface ChildProcessFacade {
	execFileSync(command: string, args: string[], options: ExecFileSyncOptions): string;
	spawn(command: string, args: string[], options?: SpawnOptions): SpawnedProcess;
	spawnSync(command: string, args: string[], options?: SpawnSyncOptions): SpawnSyncResult;
}

export const nodeFs = builtinFs as unknown as FsFacade;
export const nodePath = builtinPath as unknown as PathFacade;
export const nodeOs = builtinOs as unknown as OsFacade;
export const nodeProcess = builtinProcess as unknown as ProcessFacade;
export const nodeTimers = builtinTimers as unknown as TimersFacade;
export const nodeVm = builtinVm as unknown as VmFacade;
export const nodeChild = builtinChild as unknown as ChildProcessFacade;
