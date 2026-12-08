/**
 * Native dashboard renderer. Ports the Glass cockpit markup from the retired
 * DataviewJS script; the data comes from `dashboard/model.ts` and image fields
 * resolve from the vault first, then the remote URL.
 */
import { setIcon, TFile, type App } from 'obsidian';
import { revealOrOpen } from './open';
import type {
	DashboardAttention,
	DashboardChannel,
	DashboardFeedItem,
	DashboardModel,
	DashboardPlaylist,
	DashboardVideo,
	ImageRef,
} from './model';

export type DashboardPanel = 'playlists' | 'channels';
export type PanelMode = 'cards' | 'table';

export interface DashboardRenderContext {
	app: App;
	getMode(panel: DashboardPanel): PanelMode;
	setMode(panel: DashboardPanel, mode: PanelMode): void;
	/** Opens the support dialog. Both hosts pass the same plugin entry point. */
	onSupport: () => void;
}

const NO_PLAYLISTS = 'No playlists tracked yet.';
const NO_CHANNELS =
	'No subscriber counts found. Turn on Subscribers in Settings → Lifeline → Channels.md fields.';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function ago(value: number, unit: string): string {
	if (value === 1) return `${unit === 'hour' ? 'an' : 'a'} ${unit} ago`;
	return `${value} ${unit}s ago`;
}

/** Moment-style relative time for a past timestamp, without a library call. */
function relativeTime(then: number, now: number = Date.now()): string {
	const seconds = Math.max(0, (now - then) / 1000);
	if (seconds < 45) return 'a few seconds ago';
	if (seconds < 90) return 'a minute ago';
	if (seconds < 45 * MINUTE) return ago(Math.round(seconds / MINUTE), 'minute');
	if (seconds < 90 * MINUTE) return 'an hour ago';
	if (seconds < 22 * HOUR) return ago(Math.round(seconds / HOUR), 'hour');
	if (seconds < 36 * HOUR) return 'a day ago';
	if (seconds < 26 * DAY) return ago(Math.round(seconds / DAY), 'day');
	if (seconds < 46 * DAY) return 'a month ago';
	if (seconds < 320 * DAY) return ago(Math.round(seconds / (30 * DAY)), 'month');
	if (seconds < 548 * DAY) return 'a year ago';
	return ago(Math.round(seconds / (365 * DAY)), 'year');
}

function mk<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	cls?: string,
	text?: string,
): HTMLElementTagNameMap[K] {
	const node = createEl(tag);
	if (cls) node.className = cls;
	if (text != null) node.textContent = String(text);
	return node;
}

function add<K extends keyof HTMLElementTagNameMap>(
	parent: HTMLElement,
	tag: K,
	cls?: string,
	text?: string,
): HTMLElementTagNameMap[K] {
	const node = mk(tag, cls, text);
	parent.appendChild(node);
	return node;
}

function initialOf(label: string): string {
	const text = label.trim();
	return text ? text.charAt(0).toUpperCase() : '?';
}

function normaliseUrl(value: string): string {
	return value.trim().replace(/\/+$/, '');
}

/** Vault resource path for a local image, or null when the file is gone. */
function resourcePath(app: App, path: string): string | null {
	const file = app.vault.getAbstractFileByPath(path);
	return file instanceof TFile ? app.vault.getResourcePath(file) : null;
}

interface ImageOptions {
	blurred?: boolean;
	focus?: { x: number; y: number };
	onFail?: () => void;
}

/**
 * One image, local first and remote as the error fallback. Returns null when
 * there is nothing to draw, so callers can use their letter placeholder.
 */
function imageElement(
	app: App,
	ref: ImageRef | null,
	alt: string,
	options: ImageOptions = {},
): HTMLImageElement | null {
	const localSrc = ref?.local ? resourcePath(app, ref.local) : null;
	const src = localSrc ?? ref?.remote ?? null;
	if (!src) return null;
	const img = createEl('img');
	img.alt = alt;
	img.loading = 'lazy';
	let usedLocal = localSrc !== null;
	img.addEventListener('error', () => {
		if (usedLocal && ref?.remote) {
			usedLocal = false;
			img.src = ref.remote;
			return;
		}
		img.remove();
		options.onFail?.();
	});
	img.src = src;
	if (options.blurred) img.classList.add('lifeline-blurred');
	if (options.focus) img.style.objectPosition = `${options.focus.x}% ${options.focus.y}%`;
	return img;
}

function openPath(ctx: DashboardRenderContext, path: string): void {
	revealOrOpen(ctx.app, path);
}

function internalLink(
	parent: HTMLElement,
	text: string,
	path: string,
	ctx: DashboardRenderContext,
	extraCls?: string,
): HTMLElement {
	const anchor = add(
		parent,
		'a',
		'internal-link' + (extraCls ? ` ${extraCls}` : ''),
		text,
	);
	anchor.setAttribute('data-href', path);
	anchor.setAttribute('href', path);
	anchor.addEventListener('click', (event) => {
		event.preventDefault();
		openPath(ctx, path);
	});
	return anchor;
}

function linkInto(
	parent: HTMLElement,
	label: string,
	href: string,
	ctx: DashboardRenderContext,
	extraCls?: string,
): HTMLElement {
	if (!href) return add(parent, 'span', extraCls, label);
	if (/^https?:\/\//.test(href)) {
		const anchor = add(parent, 'a', extraCls, label);
		anchor.setAttribute('href', href);
		anchor.setAttribute('target', '_blank');
		anchor.setAttribute('rel', 'noopener');
		return anchor;
	}
	return internalLink(parent, label, href, ctx, extraCls);
}

function itemTitle(
	parent: HTMLElement,
	video: DashboardVideo,
	ctx: DashboardRenderContext,
	cls?: string,
): HTMLElement {
	return linkInto(parent, video.title, video.titleUrl, ctx, cls);
}

function fmtShort(value: number | null | undefined): string {
	const v = Number(value);
	if (!Number.isFinite(v)) return String(value ?? '');
	const abs = Math.abs(v);
	if (abs < 1000) return String(v);
	const units: Array<[number, string]> = [
		[1e9, 'B'],
		[1e6, 'M'],
		[1e3, 'K'],
	];
	for (let i = 0; i < units.length; i++) {
		const [div, suffix] = units[i] as [number, string];
		if (abs < div) continue;
		const scaled = v / div;
		const decimals = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
		let text = scaled.toFixed(decimals);
		if (text.indexOf('.') >= 0) text = text.replace(/\.?0+$/, '');
		if (Math.abs(Number(text)) < 1000) return text + suffix;
		// Rounded up to 1000 (e.g. 999500 -> "1000K"): carry into the next unit.
		if (i > 0) {
			const [nextDiv, nextSuffix] = units[i - 1] as [number, string];
			const next = (v / nextDiv).toFixed(2);
			const trimmed = next.indexOf('.') >= 0 ? next.replace(/\.?0+$/, '') : next;
			return trimmed + nextSuffix;
		}
		return text + suffix;
	}
	return String(v);
}

function numCell(value: number): HTMLElement {
	const full = Number(value).toLocaleString('en-US');
	const short = fmtShort(value);
	const el = mk('span', undefined, short);
	el.title = full;
	el.classList.add('lifeline-help');
	let showingFull = false;
	el.addEventListener('click', () => {
		showingFull = !showingFull;
		el.textContent = showingFull ? full : short;
	});
	return el;
}

function scrollToPlaylists(root: HTMLElement): void {
	const panel = root.querySelector('.lifeline-playlists-panel');
	if (panel instanceof HTMLElement) panel.scrollIntoView({ block: 'start' });
}

function heroBanners(
	model: DashboardModel,
): { refs: ImageRef[]; solo: boolean } {
	const pick = model.heroPickUrl ? normaliseUrl(model.heroPickUrl) : '';
	if (pick) {
		const match = model.channels.find(
			(channel) => normaliseUrl(channel.url) === pick,
		);
		if (match?.banner) return { refs: [match.banner], solo: true };
	}
	return {
		refs: model.channels
			.map((channel) => channel.banner)
			.filter((ref): ref is ImageRef => Boolean(ref))
			.slice(0, 4),
		solo: false,
	};
}

function paintMosaic(
	hero: HTMLElement,
	model: DashboardModel,
	ctx: DashboardRenderContext,
): void {
	for (const old of Array.from(hero.querySelectorAll(':scope > .lifeline-mosaic'))) old.remove();
	const state = heroBanners(model);
	let solo = state.solo;
	let images = state.refs
		.map((ref) =>
			imageElement(ctx.app, ref, '', {
				focus: solo ? model.heroFocus : undefined,
			}),
		)
		.filter((img): img is HTMLImageElement => img !== null);
	if (solo && images.length === 0) {
		// The picked banner is no longer on disk and has no remote fallback:
		// fall back to the mosaic rather than leaving the hero empty.
		solo = false;
		images = model.channels
			.map((channel) => channel.banner)
			.filter((ref): ref is ImageRef => Boolean(ref))
			.slice(0, 4)
			.map((ref) => imageElement(ctx.app, ref, ''))
			.filter((img): img is HTMLImageElement => img !== null);
	}
	if (images.length === 0) return;
	const mosaic = mk('div', 'lifeline-mosaic');
	mosaic.style.gridTemplateColumns = `repeat(${images.length}, minmax(0, 1fr))`;
	for (const img of images) mosaic.appendChild(img);
	hero.prepend(mosaic);
}

function bannerHero(
	host: HTMLElement,
	model: DashboardModel,
	ctx: DashboardRenderContext,
): HTMLElement {
	const hero = add(host, 'div', 'lifeline-hero');
	paintMosaic(hero, model, ctx);
	return add(hero, 'div', 'lifeline-hero-body');
}

function kpiChips(
	host: HTMLElement,
	root: HTMLElement,
	model: DashboardModel,
	ctx: DashboardRenderContext,
): void {
	const chips: Array<{ label: string; value: number; click: (() => void) | null }> = [
		{
			label: 'Channels',
			value: model.counts.channels,
			click: model.channelsPath ? () => openPath(ctx, model.channelsPath) : null,
		},
		{
			label: 'Playlists',
			value: model.counts.playlists,
			click: () => scrollToPlaylists(root),
		},
		{
			label: 'Videos',
			value: model.counts.videos,
			click: () => scrollToPlaylists(root),
		},
	];
	if (model.since) {
		chips.push({ label: 'New since sync', value: model.counts.newSince, click: null });
	}
	const wrap = add(host, 'div', 'lifeline-chips');
	for (const chip of chips) {
		const el = chip.click
			? add(wrap, 'button', 'lifeline-chip')
			: add(wrap, 'span', 'lifeline-chip');
		if (chip.click) {
			el.setAttribute('type', 'button');
			el.addEventListener('click', chip.click);
		}
		const num = add(el, 'span', 'lifeline-chip-num');
		num.appendChild(numCell(chip.value));
		add(el, 'span', 'lifeline-chip-label', chip.label);
	}
}

function feedPanel(
	host: HTMLElement,
	model: DashboardModel,
	ctx: DashboardRenderContext,
): HTMLElement {
	const panel = add(host, 'div', 'lifeline-panel');
	const head = add(panel, 'div', 'lifeline-card-h lifeline-panel-head');
	const titles = add(head, 'div', 'lifeline-panel-titles');
	add(titles, 'div', 'lifeline-card-title', 'New since last sync');
	add(
		titles,
		'div',
		'lifeline-card-count',
		model.since ? `since ${model.since}` : '',
	);
	const body = add(panel, 'div', 'lifeline-panel-body');
	const rows = model.feed.slice(0, model.limits.feed);
	if (rows.length === 0) {
		add(
			body,
			'div',
			'lifeline-empty',
			model.since
				? `Nothing new since ${model.since}.`
				: 'New videos and playlists appear after the next sync.',
		);
		return panel;
	}
	for (const item of rows) {
		drawFeedRow(body, item, ctx);
	}
	if (model.feed.length > rows.length) {
		add(body, 'div', 'lifeline-more', `+${model.feed.length - rows.length} more`);
	}
	return panel;
}

function drawFeedRow(
	body: HTMLElement,
	item: DashboardFeedItem,
	ctx: DashboardRenderContext,
): void {
	const row = add(body, 'div', 'lifeline-feed-row');
	const title = add(row, 'div', 'lifeline-feed-title');
	if (item.kind === 'playlist') {
		internalLink(title, item.playlist, item.path, ctx);
		const meta = add(row, 'div', 'lifeline-meta');
		add(meta, 'span', '', `${item.date} · new playlist · ${item.count} videos`);
		return;
	}
	itemTitle(title, item.video, ctx);
	const meta = add(row, 'div', 'lifeline-meta');
	add(meta, 'span', '', `${item.date} · `);
	linkInto(meta, item.video.channelTitle, item.video.channelUrl, ctx, 'lifeline-sub-link');
	add(meta, 'span', '', ' · ');
	internalLink(meta, item.playlist, item.path, ctx, 'lifeline-sub-link');
	if (item.video.short) {
		add(meta, 'span', '', ' · ');
		add(meta, 'span', 'lifeline-feed-tag', 'Shorts');
	}
}

function attentionPanel(
	host: HTMLElement,
	model: DashboardModel,
	ctx: DashboardRenderContext,
): HTMLElement {
	const panel = add(host, 'div', 'lifeline-panel');
	const head = add(
		panel,
		'div',
		'lifeline-attn-head' + (model.attention.length ? '' : ' lifeline-attn-clear'),
	);
	const titles = add(head, 'div', 'lifeline-attn-titles');
	add(titles, 'span', 'lifeline-attn-dot');
	add(titles, 'div', 'lifeline-attn-title', 'Needs attention');
	const total = add(
		head,
		'div',
		'lifeline-attn-total',
		model.counts.hidden ? `${model.counts.hidden} hidden` : 'All clear',
	);
	if (model.attention.length) {
		total.title = `Across ${model.attention.length} playlists`;
	}
	if (model.attention.length === 0) {
		add(panel, 'div', 'lifeline-empty', 'All clear: no hidden videos.');
		return panel;
	}
	const list = add(panel, 'div', 'lifeline-attn-list');
	const rows = model.attention.slice(0, model.limits.attention);
	for (const row of rows) {
		drawAttentionRow(list, row, ctx);
	}
	if (model.attention.length > rows.length) {
		add(
			panel,
			'div',
			'lifeline-more',
			`+${model.attention.length - rows.length} more`,
		);
	}
	return panel;
}

function drawAttentionRow(
	list: HTMLElement,
	row: DashboardAttention,
	ctx: DashboardRenderContext,
): void {
	const item = add(list, 'div', 'lifeline-attn-item');
	add(item, 'span', 'lifeline-attn-mark', '!');
	const stack = add(item, 'div', 'lifeline-attn-stack');
	internalLink(stack, row.name, row.path, ctx, 'lifeline-attn-name');
	const chips = add(stack, 'div', 'lifeline-attn-chips');
	if (row.un) {
		const chip = add(chips, 'span', 'lifeline-attn-chip lifeline-attn-chip-warn');
		add(chip, 'b', '', String(row.un));
		add(chip, 'span', '', 'unavailable');
	}
	if (row.rm) {
		const chip = add(chips, 'span', 'lifeline-attn-chip lifeline-attn-chip-bad');
		add(chip, 'b', '', String(row.rm));
		add(chip, 'span', '', 'removed');
	}
}

function addToggle(
	host: HTMLElement,
	panel: DashboardPanel,
	paint: (mode: PanelMode) => void,
	ctx: DashboardRenderContext,
): HTMLElement {
	const wrap = add(host, 'div', 'lifeline-toggle');
	const tableBtn = add(wrap, 'button', 'lifeline-toggle-btn', 'Table');
	const cardsBtn = add(wrap, 'button', 'lifeline-toggle-btn', 'Cards');
	tableBtn.setAttribute('type', 'button');
	cardsBtn.setAttribute('type', 'button');
	let mode: PanelMode = ctx.getMode(panel);
	const apply = (): void => {
		tableBtn.classList.toggle('on', mode === 'table');
		cardsBtn.classList.toggle('on', mode === 'cards');
		tableBtn.setAttribute('aria-pressed', String(mode === 'table'));
		cardsBtn.setAttribute('aria-pressed', String(mode === 'cards'));
		paint(mode);
	};
	tableBtn.addEventListener('click', () => {
		if (mode === 'table') return;
		mode = 'table';
		ctx.setMode(panel, mode);
		apply();
	});
	cardsBtn.addEventListener('click', () => {
		if (mode === 'cards') return;
		mode = 'cards';
		ctx.setMode(panel, mode);
		apply();
	});
	apply();
	return wrap;
}

function imgInto(
	parent: HTMLElement,
	app: App,
	ref: ImageRef | null,
	alt: string,
	blurred: boolean,
	onFail?: () => void,
): HTMLImageElement | null {
	const img = imageElement(app, ref, alt, { blurred, onFail });
	if (img) parent.appendChild(img);
	return img;
}

function coverArt(
	card: HTMLElement,
	playlist: DashboardPlaylist,
	ctx: DashboardRenderContext,
): void {
	const art = add(card, 'div', 'lifeline-cover-art');
	const fallback = (): void => {
		art.classList.add('lifeline-letter');
		art.textContent = initialOf(playlist.name);
	};
	const img = imgInto(
		art,
		ctx.app,
		playlist.newestItem?.thumbnail ?? null,
		'',
		playlist.newestItem?.blurred === true,
		fallback,
	);
	if (!img) fallback();
}

function playlistCovers(
	host: HTMLElement,
	rows: DashboardPlaylist[],
	ctx: DashboardRenderContext,
): void {
	const grid = add(host, 'div', 'lifeline-covers');
	for (const playlist of rows) {
		const card = add(grid, 'a', 'lifeline-cover internal-link');
		card.setAttribute('data-href', playlist.path);
		card.setAttribute('href', playlist.path);
		card.addEventListener('click', (event) => {
			event.preventDefault();
			openPath(ctx, playlist.path);
		});
		coverArt(card, playlist, ctx);
		add(card, 'div', 'lifeline-cover-veil');
		const body = add(card, 'div', 'lifeline-cover-body');
		add(body, 'div', 'lifeline-cover-name', playlist.name);
		add(
			body,
			'div',
			'lifeline-cover-meta',
			`${playlist.count} videos · newest ${playlist.newest || '-'}`,
		);
	}
}

function playlistsTable(
	host: HTMLElement,
	rows: DashboardPlaylist[],
	ctx: DashboardRenderContext,
): void {
	const wrap = add(host, 'div', 'lifeline-scroll');
	const table = add(wrap, 'table', 'lifeline-table');
	const head = add(add(table, 'thead'), 'tr');
	add(head, 'th', '', 'Playlist');
	add(head, 'th', 'lifeline-num', 'Videos');
	add(head, 'th', 'lifeline-num', 'Newest');
	const body = add(table, 'tbody');
	for (const playlist of rows) {
		const tr = add(body, 'tr');
		internalLink(add(tr, 'td'), playlist.name, playlist.path, ctx, 'lifeline-title');
		add(tr, 'td', 'lifeline-num').appendChild(numCell(playlist.count));
		add(tr, 'td', 'lifeline-num lifeline-date', playlist.newest || '-');
	}
}

function bannerInto(host: HTMLElement, channel: DashboardChannel, app: App): void {
	imgInto(host, app, channel.banner, '', false);
}

function avatarInto(
	host: HTMLElement,
	channel: DashboardChannel,
	variant: string,
	app: App,
): HTMLElement {
	const face = add(host, 'div', 'lifeline-av' + (variant ? ` ${variant}` : ''));
	const fallback = (): void => {
		face.textContent = initialOf(channel.title);
	};
	const img = imageElement(app, channel.avatar, '', { onFail: fallback });
	if (img) face.appendChild(img);
	else fallback();
	return face;
}

function channelCards(
	host: HTMLElement,
	rows: DashboardChannel[],
	ctx: DashboardRenderContext,
): void {
	const grid = add(host, 'div', 'lifeline-ch-cards');
	for (const channel of rows) {
		const card = channel.url
			? add(grid, 'a', 'lifeline-ch-card')
			: add(grid, 'div', 'lifeline-ch-card');
		if (channel.url) {
			card.setAttribute('href', channel.url);
			card.setAttribute('target', '_blank');
			card.setAttribute('rel', 'noopener');
		}
		bannerInto(add(card, 'div', 'lifeline-ch-banner'), channel, ctx.app);
		avatarInto(card, channel, 'lifeline-ch-face', ctx.app);
		const body = add(card, 'div', 'lifeline-ch-body');
		add(body, 'div', 'lifeline-ch-name', channel.title);
		if (channel.handle) add(body, 'div', 'lifeline-ch-handle', channel.handle);
		const stats = [`${fmtShort(channel.subscribers)} subs`];
		if (channel.videos != null) stats.push(`${fmtShort(channel.videos)} videos`);
		add(body, 'div', 'lifeline-ch-stats', stats.join(' · '));
	}
}

function channelsTable(
	host: HTMLElement,
	rows: DashboardChannel[],
	ctx: DashboardRenderContext,
): void {
	const wrap = add(host, 'div', 'lifeline-scroll');
	const table = add(wrap, 'table', 'lifeline-table');
	const head = add(add(table, 'thead'), 'tr');
	add(head, 'th', '', 'Channel');
	add(head, 'th', 'lifeline-num', 'Subs');
	add(head, 'th', 'lifeline-num', 'Videos');
	const body = add(table, 'tbody');
	for (const channel of rows) {
		const tr = add(body, 'tr');
		const who = add(add(tr, 'td'), 'div', 'lifeline-who');
		const art = add(who, 'div', 'lifeline-art');
		bannerInto(art, channel, ctx.app);
		avatarInto(art, channel, '', ctx.app);
		const name = add(who, 'div', 'lifeline-name');
		linkInto(name, channel.title, channel.url, ctx);
		if (channel.handle) add(name, 'div', 'lifeline-handle', channel.handle);
		add(tr, 'td', 'lifeline-num').appendChild(numCell(channel.subscribers ?? 0));
		const videos = add(tr, 'td', 'lifeline-num');
		if (channel.videos == null) add(videos, 'span', 'lifeline-date', '-');
		else videos.appendChild(numCell(channel.videos));
	}
}

function sectionHeader(
	root: HTMLElement,
	model: DashboardModel,
	ctx: DashboardRenderContext,
): void {
	const wrap = add(root, 'div', 'lifeline-wrap');
	const hero = bannerHero(wrap, model, ctx);
	const badge =
		model.status === 'ok'
			? ['lifeline-badge-ok', 'Synced']
			: model.status === 'warn'
				? ['lifeline-badge-warn', 'Synced with issues']
				: model.status === 'error'
					? ['lifeline-badge-err', 'Sync failed']
					: ['lifeline-badge-never', 'Never synced'];

	const relative = model.lastSyncAt ? relativeTime(model.lastSyncAt) : '';
	const lastSync = relative ? `Last sync ${relative}` : '';

	const titleRow = add(hero, 'div', 'lifeline-hero-title-row');
	add(titleRow, 'h1', 'lifeline-hero-title', 'YouTube dashboard');
	add(titleRow, 'span', `lifeline-badge ${badge[0] ?? ''}`, badge[1]);
	const support = add(titleRow, 'button', 'lifeline-hero-support');
	support.type = 'button';
	support.setAttribute('aria-label', 'Support');
	support.setAttribute('title', 'Support');
	setIcon(support, 'heart');
	support.addEventListener('click', () => ctx.onSupport());
	const sub = add(hero, 'div', 'lifeline-hero-sub');
	sub.textContent = [
		lastSync,
		`${model.counts.channels} channels`,
		`${model.counts.playlists} playlists`,
		`${model.counts.videos} videos`,
	]
		.filter(Boolean)
		.join(' · ');
	if (model.counts.hidden > 0) {
		add(sub, 'span', 'lifeline-warn', ` · +${model.counts.hidden} hidden`);
	}
	kpiChips(hero, root, model, ctx);

	if ((model.sections.recent && model.since) || model.sections.attention) {
		const panels = add(wrap, 'div', 'lifeline-panels');
		if (model.sections.recent && model.since) feedPanel(panels, model, ctx);
		if (model.sections.attention) attentionPanel(panels, model, ctx);
	}
}

function sectionPlaylists(
	root: HTMLElement,
	model: DashboardModel,
	ctx: DashboardRenderContext,
): void {
	const rows = model.playlists;
	const panel = add(root, 'div', 'lifeline-panel lifeline-playlists-panel');
	const head = add(panel, 'div', 'lifeline-card-h lifeline-panel-head');
	const titles = add(head, 'div', 'lifeline-panel-titles');
	add(titles, 'div', 'lifeline-card-title', 'Playlists');
	add(titles, 'div', 'lifeline-card-count', `${rows.length} tracked`);
	const body = add(panel, 'div', 'lifeline-panel-body');
	if (rows.length === 0) {
		add(body, 'div', 'lifeline-empty', NO_PLAYLISTS);
		return;
	}
	const byNewest = rows
		.slice()
		.sort((a, b) => b.newest.localeCompare(a.newest));
	const byName = rows.slice().sort((a, b) =>
		a.path === model.watchLaterPath
			? -1
			: b.path === model.watchLaterPath
				? 1
				: a.name.localeCompare(b.name),
	);
	addToggle(
		head,
		'playlists',
		(mode) => {
			body.textContent = '';
			if (mode === 'table') {
				playlistsTable(body, byName.slice(0, model.limits.cards), ctx);
			} else {
				playlistCovers(body, byNewest.slice(0, model.limits.cards), ctx);
			}
		},
		ctx,
	);
}

function sectionChannels(
	root: HTMLElement,
	model: DashboardModel,
	ctx: DashboardRenderContext,
): void {
	const rows = model.channels.filter(
		(channel) => typeof channel.subscribers === 'number',
	);
	const panel = add(root, 'div', 'lifeline-panel');
	const head = add(panel, 'div', 'lifeline-card-h lifeline-panel-head');
	const titles = add(head, 'div', 'lifeline-panel-titles');
	add(titles, 'div', 'lifeline-card-title', 'Top channels');
	add(titles, 'div', 'lifeline-card-count', 'by subscribers');
	const body = add(panel, 'div', 'lifeline-panel-body');
	if (rows.length === 0) {
		add(body, 'div', 'lifeline-empty', NO_CHANNELS);
		return;
	}
	addToggle(
		head,
		'channels',
		(mode) => {
			body.textContent = '';
			const top = rows.slice(0, model.limits.channels);
			if (mode === 'table') channelsTable(body, top, ctx);
			else channelCards(body, top, ctx);
		},
		ctx,
	);
}

/** Render the whole dashboard into `root` (which becomes `.lifeline-dash`). */
export function renderDashboard(
	root: HTMLElement,
	model: DashboardModel,
	ctx: DashboardRenderContext,
): void {
	root.classList.add('lifeline-dash');
	sectionHeader(root, model, ctx);
	if (model.sections.playlists) sectionPlaylists(root, model, ctx);
	if (model.sections.topChannels) sectionChannels(root, model, ctx);
}
