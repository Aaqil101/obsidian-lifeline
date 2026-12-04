/**
 * One native note-view block. The block reads its note or companion data note,
 * parses the bullets, and hands them to the shared renderer. It repaints when
 * the shared change signal fires and when the note or companion is edited, so
 * a sync or a hand edit lands without pressing Refresh.
 */
import { Events, MarkdownRenderChild, TFile } from 'obsidian';
import type LifelinePlugin from '../main';
import { dataNotePath, outputPaths } from '../markdown';
import { VIEWS_CHANGED } from './events';
import type { NoteViewKind } from './kind';
import { parseNote, type ParsedPage } from './parse';
import { NoteViewHost } from './render';

export class NoteViewBlock extends MarkdownRenderChild {
	private host: NoteViewHost | null = null;
	private generation = 0;
	private modifyTimer: number | null = null;
	private readonly notePath: string;
	private readonly dataPath: string;

	constructor(
		private readonly plugin: LifelinePlugin,
		containerEl: HTMLElement,
		private readonly kind: NoteViewKind,
		sourcePath: string,
	) {
		super(containerEl);
		this.notePath = sourcePath;
		this.dataPath = dataNotePath(sourcePath);
	}

	onload(): void {
		this.containerEl.addClass('lifeline-views');
		this.host = new NoteViewHost(this.containerEl, {
			kind: this.kind,
			app: this.plugin.app,
			plugin: this.plugin,
			sourcePath: this.notePath,
			channelsPath: this.channelsPath(),
			refresh: () => {
				void this.refresh();
			},
		});
		this.registerEvent(
			(this.plugin.app.workspace as Events).on(VIEWS_CHANGED, () => {
				if (!this.plugin.syncing) void this.refresh();
			}),
		);
		this.registerEvent(
			this.plugin.app.vault.on('modify', (file) => {
				if (file instanceof TFile && (file.path === this.notePath || file.path === this.dataPath)) {
					this.schedule();
				}
			}),
		);
		this.registerEvent(
			this.plugin.app.metadataCache.on('changed', (file: TFile) => {
				if (file.path === this.notePath || file.path === this.dataPath) this.schedule();
			}),
		);
		void this.refresh();
	}

	onunload(): void {
		if (this.modifyTimer !== null) window.clearTimeout(this.modifyTimer);
		this.modifyTimer = null;
		this.host?.destroy();
		this.host = null;
	}

	private schedule(): void {
		if (this.modifyTimer !== null) return;
		this.modifyTimer = window.setTimeout(() => {
			this.modifyTimer = null;
			if (!this.plugin.syncing) void this.refresh();
		}, 200);
	}

	private async refresh(): Promise<void> {
		const generation = ++this.generation;
		try {
			const page = await this.readPage(this.notePath, this.dataPath);
			const channelsPath = this.channelsPath();
			const channels = this.kind === 'channels' ? null : await this.readChannels(channelsPath);
			if (generation !== this.generation || !page) return;
			this.host?.setData(page, channels, channelsPath);
		} catch (err) {
			console.error('Lifeline: could not read a note view', err);
			if (generation === this.generation) {
				this.host?.showError('Could not read this note. Refresh to retry.');
			}
		}
	}

	private channelsPath(): string {
		return outputPaths(this.plugin.settings.outputFolder, this.plugin.settings.imagesFolder)
			.channels;
	}

	private async readPage(notePath: string, dataPath: string): Promise<ParsedPage | null> {
		const noteFile = this.plugin.app.vault.getAbstractFileByPath(notePath);
		if (!(noteFile instanceof TFile)) return null;
		const dataFile = this.plugin.app.vault.getAbstractFileByPath(dataPath);
		const source = dataFile instanceof TFile ? dataFile : noteFile;
		const content = await this.plugin.app.vault.cachedRead(source);
		const frontmatter = this.plugin.app.metadataCache.getFileCache(noteFile)?.frontmatter ?? {};
		return parseNote(
			notePath,
			content,
			{ mtime: source.stat.mtime, size: source.stat.size },
			frontmatter,
		);
	}

	private async readChannels(channelsPath: string): Promise<ParsedPage | null> {
		const dataPath = dataNotePath(channelsPath);
		const noteFile = this.plugin.app.vault.getAbstractFileByPath(channelsPath);
		const dataFile = this.plugin.app.vault.getAbstractFileByPath(dataPath);
		const source = dataFile instanceof TFile ? dataFile : noteFile;
		if (!(source instanceof TFile)) return null;
		const content = await this.plugin.app.vault.cachedRead(source);
		const frontmatter =
			noteFile instanceof TFile
				? this.plugin.app.metadataCache.getFileCache(noteFile)?.frontmatter ?? {}
				: {};
		return parseNote(
			channelsPath,
			content,
			{ mtime: source.stat.mtime, size: source.stat.size },
			frontmatter,
		);
	}
}

