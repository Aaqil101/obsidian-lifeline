/**
 * Filesystem-backed stand-in for Obsidian's vault, adapter, `TFile`, and
 * `TFolder`.
 *
 * Only what `src/sync.ts`, `src/stateStore.ts`, `src/syncLog.ts`, and
 * `src/markdown.ts` actually touch is implemented. Paths are vault-relative
 * with forward slashes, exactly like Obsidian's, and anything that resolves
 * outside the vault root is rejected.
 */
import { nodeFs, nodePath } from '../src/nodeRuntime';
import { writeFileAtomic } from './atomic';

/** True when a vault-relative path names an existing directory. */
function isDirectory(fullPath: string): boolean {
	try {
		return nodeFs.statSync(fullPath).isDirectory();
	} catch {
		return false;
	}
}

function isFile(fullPath: string): boolean {
	try {
		return nodeFs.statSync(fullPath).isFile();
	} catch {
		return false;
	}
}

function toArrayBuffer(data: Uint8Array): ArrayBuffer {
	const copy = new Uint8Array(data.byteLength);
	copy.set(data);
	return copy.buffer;
}

/** A file in the vault. Constructed by the vault, never by callers. */
export class TFile {
	readonly vault: FsVault;
	constructor(
		readonly path: string,
		readonly fsPath: string,
		vault: FsVault,
	) {
		this.vault = vault;
	}
	get name(): string {
		return this.path.slice(this.path.lastIndexOf('/') + 1);
	}
	get basename(): string {
		const name = this.name;
		const dot = name.lastIndexOf('.');
		return dot <= 0 ? name : name.slice(0, dot);
	}
	get extension(): string {
		const name = this.name;
		const dot = name.lastIndexOf('.');
		return dot <= 0 ? '' : name.slice(dot + 1);
	}
}

/** A folder in the vault. `children` reads the directory on each access. */
export class TFolder {
	readonly vault: FsVault;
	constructor(
		readonly path: string,
		readonly fsPath: string,
		vault: FsVault,
	) {
		this.vault = vault;
	}
	get name(): string {
		return this.path ? this.path.slice(this.path.lastIndexOf('/') + 1) : nodePath.basename(this.fsPath);
	}
	get isRoot(): boolean {
		return this.path === '';
	}
	get children(): Array<TFile | TFolder> {
		return this.vault.childrenOf(this);
	}
}

/** The `DataAdapter` surface the engine calls. */
export class FsAdapter {
	constructor(private readonly vault: FsVault) {}

	private resolve(target: string): string {
		return this.vault.resolvePath(target);
	}

	async exists(target: string): Promise<boolean> {
		return nodeFs.existsSync(this.resolve(target));
	}

	async read(target: string): Promise<string> {
		return nodeFs.readFileSync(this.resolve(target), 'utf8');
	}

	async write(target: string, data: string): Promise<void> {
		this.vault.writeText(target, data);
	}

	async remove(target: string): Promise<void> {
		nodeFs.rmSync(this.resolve(target), { force: false });
	}

	async rename(from: string, to: string): Promise<void> {
		const target = this.resolve(to);
		nodeFs.mkdirSync(nodePath.dirname(target), { recursive: true });
		nodeFs.renameSync(this.resolve(from), target);
	}

	async list(folder: string): Promise<{ files: string[]; folders: string[] }> {
		const full = this.resolve(folder);
		const files: string[] = [];
		const folders: string[] = [];
		for (const entry of nodeFs.readdirSync(full, { withFileTypes: true })) {
			const relative = folder ? `${folder}/${entry.name}` : entry.name;
			if (entry.isDirectory()) folders.push(relative);
			else files.push(relative);
		}
		return { files, folders };
	}

	async readBinary(target: string): Promise<ArrayBuffer> {
		return toArrayBuffer(nodeFs.readFileSync(this.resolve(target)));
	}

	async writeBinary(target: string, data: ArrayBuffer): Promise<void> {
		const full = this.resolve(target);
		nodeFs.mkdirSync(nodePath.dirname(full), { recursive: true });
		nodeFs.writeFileSync(full, new Uint8Array(data));
	}

	async mkdir(target: string): Promise<void> {
		nodeFs.mkdirSync(this.resolve(target), { recursive: true });
	}
}

/** A vault rooted at one absolute directory. */
export class FsVault {
	readonly adapter: FsAdapter;

	constructor(
		readonly root: string,
		readonly configDir: string,
	) {
		this.adapter = new FsAdapter(this);
	}

	/** Strip Obsidian's path decoration and reject escapes above the root. */
	resolvePath(vaultPath: string): string {
		const cleaned = normalizeVaultPath(vaultPath);
		const full = nodePath.resolve(this.root, ...cleaned.split('/').filter(Boolean));
		const relative = nodePath.relative(this.root, full);
		if (relative.startsWith('..') || nodePath.isAbsolute(relative)) {
			throw new Error(`Path escapes the vault: ${vaultPath}`);
		}
		return full;
	}

	/** Write UTF-8 through a temporary file, so a crash never truncates. */
	writeText(vaultPath: string, data: string): void {
		writeFileAtomic(this.resolvePath(vaultPath), data);
	}

	childrenOf(folder: TFolder): Array<TFile | TFolder> {
		const children: Array<TFile | TFolder> = [];
		for (const entry of nodeFs.readdirSync(folder.fsPath, { withFileTypes: true })) {
			const childPath = folder.path ? `${folder.path}/${entry.name}` : entry.name;
			const childFull = nodePath.join(folder.fsPath, entry.name);
			children.push(
				entry.isDirectory()
					? new TFolder(childPath, childFull, this)
					: new TFile(childPath, childFull, this),
			);
		}
		return children;
	}

	getRoot(): TFolder {
		return new TFolder('', this.root, this);
	}

	getFolderByPath(vaultPath: string): TFolder | null {
		const full = this.resolvePath(vaultPath);
		return isDirectory(full) ? new TFolder(normalizeVaultPath(vaultPath), full, this) : null;
	}

	getAbstractFileByPath(vaultPath: string): TFile | TFolder | null {
		const full = this.resolvePath(vaultPath);
		const normalized = normalizeVaultPath(vaultPath);
		if (isDirectory(full)) return new TFolder(normalized, full, this);
		if (isFile(full)) return new TFile(normalized, full, this);
		return null;
	}

	async cachedRead(file: TFile): Promise<string> {
		return nodeFs.readFileSync(file.fsPath, 'utf8');
	}

	async create(vaultPath: string, data: string): Promise<TFile> {
		this.writeText(vaultPath, data);
		const normalized = normalizeVaultPath(vaultPath);
		return new TFile(normalized, this.resolvePath(vaultPath), this);
	}

	async createFolder(vaultPath: string): Promise<TFolder> {
		const full = this.resolvePath(vaultPath);
		nodeFs.mkdirSync(full, { recursive: true });
		return new TFolder(normalizeVaultPath(vaultPath), full, this);
	}

	async modify(file: TFile, data: string): Promise<void> {
		this.writeText(file.path, data);
	}
}

/** Obsidian's normalizePath, minus the parts the engine never relies on. */
export function normalizeVaultPath(value: string): string {
	return value
		.replace(/\\/g, '/')
		.replace(/\/+/g, '/')
		.replace(/^\/+/, '')
		.replace(/\/+$/, '');
}
