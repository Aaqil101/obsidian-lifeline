/**
 * Native note-view renderer. It draws the same Poster, Chips, and Table
 * layouts as the retired DataviewJS scripts, from the bullets parsed out of
 * the note or its companion. The toolbar writes the shared settings and asks
 * the host to refresh, so every open view of a kind follows a layout or filter
 * change without a sync.
 */
import type { App } from 'obsidian';
import type LifelinePlugin from '../main';
import type { ChannelsFieldSettings, RemovedFilter, ShortsFilter } from '../types';
import { openDropdownMenu } from '../ui/dropdownMenu';
import {
	DEFAULT_VIEW_PAGE_SIZE,
	noteViewNoun,
	noteViewSection,
	normalizeViewPageSize,
	type NoteViewKind,
} from './kind';
import {
	buildEntries,
	dateText,
	fmtShort,
	imageValue,
	itemBanner,
	itemImage,
	itemThumbnail,
	orderEntries,
	parseDate,
	parseLink,
	scopesForEntry,
	type DateValue,
	type Entry,
	type ImageValue,
	type LinkValue,
} from './model';
import type { ParsedPage, ViewItem } from './parse';

type Layout = 'poster' | 'chips' | 'table';

interface Ctx {
	app: App;
	plugin: LifelinePlugin;
	sourcePath: string;
	channelsPath: string;
	channels: Map<string, ViewItem>;
}

export interface NoteViewHostOptions {
	kind: NoteViewKind;
	app: App;
	plugin: LifelinePlugin;
	sourcePath: string;
	channelsPath: string;
	refresh: () => void;
}

const LAYOUT_CHOICES: Array<[Layout, string]> = [
	['poster', 'Poster'],
	['chips', 'Chips'],
	['table', 'Table'],
];

const SHORTS_CHOICES: Array<[ShortsFilter, string]> = [
	['all', 'All'],
	['hide', 'Videos'],
	['only', 'Shorts'],
];

const REMOVED_CHOICES: Array<[RemovedFilter, string]> = [
	['all', 'All'],
	['hide', 'Live'],
	['only', 'Removed'],
];

function el<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	cls?: string,
	text?: string,
): HTMLElementTagNameMap[K] {
	const node = createEl(tag);
	if (cls) node.className = cls;
	if (text != null) node.textContent = text;
	return node;
}

function initialOf(label: string): string {
	const text = label.trim();
	return text ? text.charAt(0).toUpperCase() : '?';
}

function migrateLayout(value: unknown): Layout {
	if (value === 'chips' || value === 'table') return value;
	return 'poster';
}

function linkNode(label: string, href: string, cls?: string): HTMLElement {
	const anchor = el('a', cls, label);
	if (href) anchor.href = href;
	return anchor;
}

function imageSrc(ctx: Ctx, image: ImageValue | null, fromPath?: string): string | null {
	if (!image) return null;
	if (!image.local) return image.target;
	try {
		const file = ctx.app.metadataCache.getFirstLinkpathDest(
			image.target,
			fromPath ?? ctx.sourcePath,
		);
		return file ? ctx.app.vault.getResourcePath(file) : image.remote || null;
	} catch {
		return image.remote || null;
	}
}

function imageFallback(image: ImageValue | null): string {
	return image?.local && image.remote ? image.remote : '';
}

function softened(ctx: Ctx, item: ViewItem, img: HTMLImageElement): void {
	if (!item.sensitive) return;
	const manual = ctx.plugin.settings.blurredThumbnailVideos;
	const id = videoIdOf(item);
	if (!ctx.plugin.settings.blurAgeRestricted && !manual.includes(id)) return;
	img.classList.add('lv-blurred', 'lv-blur-target');
	img.title = 'Click to reveal';
	img.addEventListener('click', (event) => {
		event.preventDefault();
		event.stopPropagation();
		const blurred = img.classList.toggle('lv-blurred');
		img.title = blurred ? 'Click to reveal' : '';
	});
}

function videoIdOf(item: ViewItem): string {
	const href = parseLink(item.title).href;
	const found = /(?:[?&]v=|youtu\.be\/|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/.exec(href);
	return found ? (found[1] as string) : '';
}

function handleImageError(
	img: HTMLImageElement,
	image: ImageValue | null,
	onDead: () => void,
): void {
	const remote = imageFallback(image);
	if (remote && img.dataset.remoteTried !== '1') {
		img.dataset.remoteTried = '1';
		img.src = remote;
		return;
	}
	onDead();
}

function thumb(
	ctx: Ctx,
	item: ViewItem,
	label: string,
	pick?: (item: ViewItem) => ImageValue | null,
): HTMLElement | null {
	const image = (pick ?? itemImage)(item);
	const src = imageSrc(ctx, image);
	if (!src) return null;
	const box = el('div', 'lv-thumb');
	const img = el('img');
	img.src = src;
	img.alt = label;
	img.loading = 'lazy';
	img.decoding = 'async';
	img.addEventListener('error', () => {
		handleImageError(img, image, () => {
			box.textContent = initialOf(label);
		});
	});
	softened(ctx, item, img);
	box.appendChild(img);
	return box;
}

function datePart(ctx: Ctx, value: string | undefined, cls: string): HTMLElement {
	const date = parseDate(value);
	if (!date) return el('span', cls, '-');
	if (date.target) {
		const anchor = el('a', `internal-link ${cls}`, date.text);
		anchor.href = date.target;
		anchor.setAttribute('data-href', date.target);
		anchor.addEventListener('click', (event) => {
			event.preventDefault();
			void ctx.app.workspace.openLinkText(date.target as string, ctx.sourcePath, false);
		});
		return anchor;
	}
	return el('span', cls, date.text);
}

function fmtDate(value: string | undefined): string {
	return dateText(value);
}

function channelFace(ctx: Ctx, channel: LinkValue, item: ViewItem): string | null {
	const href = channel.href.trim();
	const label = channel.label.trim().toLowerCase();
	const row = (href ? ctx.channels.get(href) : null) ?? (label ? ctx.channels.get(label) : null);
	const image = row ? itemImage(row) : imageValue(item, 'avatar', 'avatar_url');
	return imageSrc(ctx, image, row ? ctx.channelsPath : ctx.sourcePath);
}

function tint(node: HTMLElement, label: string): void {
	let h = 0;
	for (let i = 0; i < label.length; i += 1) h = (h * 31 + label.charCodeAt(i)) % 360;
	node.style.background = `linear-gradient(135deg, hsl(${h}, 62%, 50%), hsl(${(h + 40) % 360}, 58%, 38%))`;
}

function channelBadge(ctx: Ctx, channel: LinkValue, item: ViewItem): HTMLElement {
	const label = channel.label.trim() || '?';
	const node = el('span', 'lv-cine-badge');
	const src = channelFace(ctx, channel, item);
	if (src) {
		node.classList.add('lv-cine-badge--img');
		const img = el('img');
		img.src = src;
		img.alt = '';
		img.loading = 'lazy';
		img.decoding = 'async';
		img.addEventListener('error', () => {
			img.remove();
			node.classList.remove('lv-cine-badge--img');
			node.textContent = label.charAt(0).toUpperCase() || '?';
			tint(node, label);
		});
		node.appendChild(img);
		return node;
	}
	node.textContent = label.charAt(0).toUpperCase() || '?';
	tint(node, label);
	return node;
}

function statusBadges(item: ViewItem): HTMLElement[] {
	const badges: HTMLElement[] = [];
	if (item.blocked) badges.push(el('span', 'lv-video-badge lv-video-badge--blocked', 'Blocked'));
	if (item.upcoming) badges.push(el('span', 'lv-video-badge lv-video-badge--upcoming', 'Upcoming'));
	return badges;
}

function cineDatePill(
	ctx: Ctx,
	label: string,
	date: DateValue | null,
	cls: string,
): HTMLElement {
	const pill = date?.target ? el('a', `lv-cine-pill ${cls} internal-link`) : el('span', `lv-cine-pill ${cls}`);
	if (date?.target) {
		pill.setAttribute('href', date.target);
		pill.setAttribute('data-href', date.target);
		pill.addEventListener('click', (event) => {
			event.preventDefault();
			void ctx.app.workspace.openLinkText(date.target as string, ctx.sourcePath, false);
		});
	}
	pill.appendChild(el('span', 'lv-cine-pill-label', label));
	pill.appendChild(el('span', 'lv-cine-date', date?.text ?? ''));
	return pill;
}

function playGlyph(): SVGElement {
	const icon = createSvg('svg');
	icon.setAttribute('viewBox', '0 0 24 24');
	icon.setAttribute('aria-hidden', 'true');
	const path = createSvg('path');
	path.setAttribute('d', 'M8 5v14l11-7z');
	icon.appendChild(path);
	return icon;
}

/** The filled refresh glyph the retired note-view toolbar used. */
function refreshGlyph(): SVGElement {
	const icon = createSvg('svg');
	icon.setAttribute('viewBox', '0 0 24 24');
	icon.setAttribute('width', '17');
	icon.setAttribute('height', '17');
	icon.setAttribute('fill', 'currentColor');
	icon.setAttribute('aria-hidden', 'true');
	icon.setAttribute('focusable', 'false');
	const path = createSvg('path');
	path.setAttribute(
		'd',
		'M17.65 6.35A7.96 7.96 0 0 0 12 4a8 8 0 1 0 7.73 10h-2.08A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z',
	);
	path.setAttribute('fill', 'currentColor');
	icon.appendChild(path);
	return icon;
}

function ticketDate(iso: string): { year: string; month: string; day: string } | null {
	const found = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
	if (!found) return null;
	const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
	return {
		year: found[1] as string,
		month: months[Number(found[2]) - 1] ?? (found[2] as string),
		day: found[3] as string,
	};
}

function want(ctx: Ctx, key: keyof ChannelsFieldSettings): boolean {
	return ctx.plugin.settings.channelsFields[key] !== false;
}

function channelsPosterCard(ctx: Ctx, item: ViewItem): HTMLElement {
	const link = parseLink(item.channel);
	const node = el('article', 'lv-poster-card lv-amb');
	const backdrop = el('div', 'lv-amb-bg');
	const bannerSrc = imageSrc(ctx, itemBanner(item));
	if (bannerSrc) {
		const img = el('img');
		img.src = bannerSrc;
		img.alt = '';
		img.loading = 'lazy';
		img.decoding = 'async';
		img.addEventListener('error', () => img.remove());
		backdrop.appendChild(img);
	}
	node.appendChild(backdrop);

	const body = el('div', 'lv-amb-body');
	const avatar = el('div', 'lv-poster-avatar');
	const avatarSrc = imageSrc(ctx, itemImage(item));
	if (avatarSrc) {
		const img = el('img');
		img.src = avatarSrc;
		img.alt = link.label;
		img.loading = 'lazy';
		img.decoding = 'async';
		img.addEventListener('error', () => {
			avatar.textContent = initialOf(link.label);
		});
		avatar.appendChild(img);
	} else {
		avatar.textContent = initialOf(link.label);
	}
	body.appendChild(avatar);
	body.appendChild(linkNode(link.label, link.href, 'lv-amb-name'));
	if (item.handle) body.appendChild(el('div', 'lv-amb-handle', String(item.handle)));
	const chips = el('div', 'lv-amb-chips');
	const addChip = (key: keyof ChannelsFieldSettings, value: number | undefined, label: string): void => {
		if (!want(ctx, key) || typeof value !== 'number') return;
		const chip = el('span', 'lv-amb-chip');
		chip.appendChild(el('b', undefined, fmtShort(value)));
		chip.appendChild(el('span', undefined, label));
		chip.title = `${value.toLocaleString('en-US')} ${label}`;
		chips.appendChild(chip);
	};
	addChip('subscribers', item.subscribers, 'subs');
	addChip('videos', item.videos, 'videos');
	addChip('views', item.views, 'views');
	if (chips.childElementCount) body.appendChild(chips);
	node.appendChild(body);
	return node;
}

function channelsChipRow(ctx: Ctx, item: ViewItem): HTMLElement {
	const link = parseLink(item.channel);
	const row = el('div', 'lv-chip lv-chip--split');
	const main = el('div', 'lv-chip-main');
	const image = thumb(ctx, item, link.label);
	if (image) main.appendChild(image);
	const body = el('div', 'lv-body');
	body.appendChild(linkNode(link.label, link.href, 'lv-title'));
	if (want(ctx, 'handle') && item.handle) body.appendChild(el('div', 'lv-meta', String(item.handle)));
	main.appendChild(body);
	row.appendChild(main);

	const pane = el('div', 'lv-chip-pane');
	const stats = el('div', 'lv-chip-stats');
	const addStat = (key: keyof ChannelsFieldSettings, value: number | undefined, label: string): void => {
		if (!want(ctx, key) || typeof value !== 'number') return;
		const box = el('div', 'lv-chip-stat');
		const valueEl = el('div', 'lv-chip-stat-v', fmtShort(value));
		valueEl.title = `${value.toLocaleString('en-US')} ${label}`;
		box.appendChild(valueEl);
		box.appendChild(el('div', 'lv-chip-stat-l', label));
		stats.appendChild(box);
	};
	addStat('subscribers', item.subscribers, 'subs');
	addStat('videos', item.videos, 'videos');
	addStat('views', item.views, 'views');
	if (stats.childElementCount) pane.appendChild(stats);
	if (want(ctx, 'subscribedOn')) {
		const iso = fmtDate(item.subscribed_on);
		if (iso && iso !== '-') {
			const since = el('div', 'lv-chip-since');
			since.appendChild(document.createTextNode('subscribed since '));
			since.appendChild(datePart(ctx, item.subscribed_on, 'lv-chip-since-date'));
			pane.appendChild(since);
		}
	}
	if (pane.childElementCount) row.appendChild(pane);
	return row;
}

function channelsCoverRow(ctx: Ctx, item: ViewItem): HTMLTableRowElement {
	const link = parseLink(item.channel);
	const row = createEl('tr');
	const cell = createEl('td');
	const who = el('div', 'lv-cover-who');
	const art = el('div', 'lv-cover-art');
	const banner = imageSrc(ctx, itemBanner(item));
	if (banner) {
		const img = el('img');
		img.src = banner;
		img.alt = '';
		img.loading = 'lazy';
		img.decoding = 'async';
		img.addEventListener('error', () => img.remove());
		art.appendChild(img);
	}
	const face = el('div', 'lv-cover-av');
	const avatar = imageSrc(ctx, itemImage(item));
	if (avatar) {
		const img = el('img');
		img.src = avatar;
		img.alt = '';
		img.loading = 'lazy';
		img.decoding = 'async';
		img.addEventListener('error', () => {
			img.remove();
			face.textContent = initialOf(link.label);
		});
		face.appendChild(img);
	} else {
		face.textContent = initialOf(link.label);
	}
	art.appendChild(face);
	who.appendChild(art);
	const stack = el('div', 'lv-cover-name');
	stack.appendChild(linkNode(link.label, link.href, ''));
	if (want(ctx, 'handle') && item.handle) stack.appendChild(el('div', 'lv-cover-handle', String(item.handle)));
	const bits: HTMLElement[] = [];
	if (want(ctx, 'channelId') && item.id) {
		const id = String(item.id);
		const span = el('span', 'lv-cover-id', id.length > 12 ? `${id.slice(0, 8)}…` : id);
		span.title = id;
		bits.push(span);
	}
	if (want(ctx, 'country') && item.country) bits.push(el('span', 'lv-cover-country', String(item.country)));
	if (want(ctx, 'status') && item.status) bits.push(el('span', 'lv-cover-status', String(item.status)));
	if (bits.length) {
		const meta = el('div', 'lv-cover-meta');
		bits.forEach((bit, index) => {
			if (index) meta.appendChild(el('span', 'lv-cover-dot'));
			meta.appendChild(bit);
		});
		stack.appendChild(meta);
	}
	who.appendChild(stack);
	cell.appendChild(who);
	row.appendChild(cell);
	return row;
}

function channelsCoverNum(value: number | undefined): HTMLTableCellElement {
	const td = el('td', 'lv-cover-num', typeof value === 'number' ? fmtShort(value) : '-');
	if (typeof value === 'number') td.title = value.toLocaleString('en-US');
	return td;
}

function channelsCoverTrack(ctx: Ctx, item: ViewItem): HTMLTableCellElement {
	const td = el('td', 'lv-cover-track');
	const line = (label: string, value: string | undefined): void => {
		const text = fmtDate(value);
		if (!text || text === '-') return;
		const row = el('div', 'lv-cover-track-row');
		row.appendChild(el('span', 'lv-cover-track-l', label));
		row.appendChild(datePart(ctx, value, 'lv-cover-track-v'));
		td.appendChild(row);
	};
	if (want(ctx, 'subscribedOn')) line('since', item.subscribed_on);
	if (want(ctx, 'syncDates')) {
		line('first', item.first_seen);
		line('last', item.last_seen);
	}
	return td;
}

function channelsTable(
	ctx: Ctx,
	host: HTMLElement,
	items: Entry[],
	onPaint: (shown: number) => void,
	pageSize: number,
): void {
	host.classList.add('lv-cover');
	const cols: Array<[string, string, (item: ViewItem) => HTMLElement]> = [];
	if (want(ctx, 'subscribers')) cols.push(['Subs', 'lv-cover-num', (item) => channelsCoverNum(item.subscribers)]);
	if (want(ctx, 'videos')) cols.push(['Videos', 'lv-cover-num', (item) => channelsCoverNum(item.videos)]);
	if (want(ctx, 'views')) cols.push(['Views', 'lv-cover-num', (item) => channelsCoverNum(item.views)]);
	if (want(ctx, 'subscribedOn') || want(ctx, 'syncDates')) {
		cols.push(['Tracked', 'lv-cover-track-h', (item) => channelsCoverTrack(ctx, item)]);
	}
	const table = el('table', 'lv-cover-table');
	const thead = el('thead');
	const head = thead.createEl('tr');
	head.appendChild(el('th', undefined, 'Channel'));
	for (const col of cols) head.appendChild(el('th', col[1], col[0]));
	table.appendChild(thead);
	const tbody = el('tbody');
	table.appendChild(tbody);
	host.appendChild(table);
	mount(
		tbody,
		items,
		(item) => {
			const row = channelsCoverRow(ctx, item);
			for (const col of cols) row.appendChild(col[2](item));
			return row;
		},
		onPaint,
		pageSize,
		host,
	);
}

function videoPosterCard(ctx: Ctx, item: ViewItem): HTMLElement {
	const link = parseLink(item.title);
	const channel = parseLink(item.channel);
	const node = el('article', 'lv-poster-card lv-poster-cinema');
	const image = itemThumbnail(item);
	const bannerSrc = imageSrc(ctx, image);
	const banner = el('div', 'lv-poster-banner');
	if (!bannerSrc) banner.classList.add('lv-cine-noimg');
	if (bannerSrc) {
		const img = el('img');
		img.src = bannerSrc;
		img.alt = '';
		img.loading = 'lazy';
		img.decoding = 'async';
		img.addEventListener('error', () => {
			handleImageError(img, image, () => {
				img.remove();
				banner.classList.add('lv-cine-noimg');
			});
		});
		softened(ctx, item, img);
		banner.appendChild(img);
	}
	banner.appendChild(el('span', 'lv-cine-fallback', initialOf(link.label)));

	const added = parseDate(item.date);
	if (added) {
		const dates = el('div', 'lv-cine-dates');
		dates.appendChild(cineDatePill(ctx, 'Added', added, 'lv-cine-pill--added'));
		banner.appendChild(dates);
	}
	const flags = statusBadges(item);
	if (flags.length) {
		const flagRow = el('div', 'lv-cine-flags');
		for (const badge of flags) flagRow.appendChild(badge);
		banner.appendChild(flagRow);
	}
	if (link.href) {
		const play = el('button', 'lv-cine-play');
		play.type = 'button';
		play.appendChild(el('span', 'lv-sr', 'Open on YouTube'));
		play.addEventListener('click', () => {
			window.open(link.href, '_blank', 'noopener');
		});
		const circle = el('span', 'lv-cine-play-circle');
		circle.appendChild(playGlyph());
		play.appendChild(circle);
		banner.appendChild(play);
	}

	const veil = el('div', 'lv-cine-veil');
	veil.appendChild(linkNode(link.label, link.href, 'lv-cine-title'));
	const published = fmtDate(item.published);
	if (channel.label || published) {
		const meta = el('div', 'lv-cine-meta');
		if (channel.label) {
			meta.appendChild(channelBadge(ctx, channel, item));
			meta.appendChild(linkNode(channel.label, channel.href, 'lv-cine-channel'));
		}
		if (published) meta.appendChild(el('span', 'lv-cine-pub', `Published ${published}`));
		veil.appendChild(meta);
	}
	banner.appendChild(veil);
	node.appendChild(banner);
	return node;
}

function videoChipRow(ctx: Ctx, item: ViewItem): HTMLElement {
	const link = parseLink(item.title);
	const row = el('div', 'lv-chip lv-chip--ticket');
	const main = el('div', 'lv-chip-main');
	const image = thumb(ctx, item, link.label, itemThumbnail);
	if (image) main.appendChild(image);
	const body = el('div', 'lv-body');
	body.appendChild(linkNode(link.label, link.href, 'lv-title'));

	const channel = parseLink(item.channel);
	const meta = el('div', 'lv-meta lv-meta--ticket');
	const face = channelFace(ctx, channel, item);
	if (face) {
		const ring = el('span', 'lv-ticket-face');
		const img = el('img');
		img.src = face;
		img.alt = '';
		img.loading = 'lazy';
		img.decoding = 'async';
		img.addEventListener('error', () => ring.remove());
		ring.appendChild(img);
		meta.appendChild(ring);
	}
	const who = el('span', 'lv-ticket-who');
	if (channel.label) who.appendChild(linkNode(channel.label, channel.href, 'lv-ticket-chan'));
	const published = fmtDate(item.published);
	if (published) who.appendChild(el('span', 'lv-ticket-pub', `Published ${published}`));
	if (who.childElementCount) meta.appendChild(who);
	for (const badge of statusBadges(item)) meta.appendChild(badge);
	if (meta.childElementCount) body.appendChild(meta);
	main.appendChild(body);
	row.appendChild(main);

	const parts = ticketDate(fmtDate(item.date));
	if (parts) {
		const date = parseDate(item.date);
		const stub = date?.target ? el('a', 'lv-ticket-stub internal-link') : el('div', 'lv-ticket-stub');
		if (date?.target) {
			stub.setAttribute('href', date.target);
			stub.setAttribute('data-href', date.target);
			stub.addEventListener('click', (event) => {
				event.preventDefault();
				void ctx.app.workspace.openLinkText(date.target as string, ctx.sourcePath, false);
			});
		}
		stub.appendChild(el('div', 'lv-ticket-mon', parts.month));
		stub.appendChild(el('div', 'lv-ticket-day', parts.day));
		stub.appendChild(el('div', 'lv-ticket-yr', parts.year));
		row.appendChild(stub);
	}
	return row;
}

function videoTable(
	ctx: Ctx,
	host: HTMLElement,
	items: Entry[],
	onPaint: (shown: number) => void,
	pageSize: number,
): void {
	host.classList.add('lv-ledger');
	const table = el('table', 'lv-ledger-table');
	const thead = el('thead');
	const head = thead.createEl('tr');
	head.appendChild(el('th', undefined, 'Video'));
	head.appendChild(el('th', undefined, 'Channel'));
	head.appendChild(el('th', 'lv-r', 'Published'));
	head.appendChild(el('th', 'lv-r', 'Added'));
	table.appendChild(thead);
	const tbody = el('tbody');
	table.appendChild(tbody);
	host.appendChild(table);
	const rowFor = (item: ViewItem): HTMLTableRowElement => {
		const title = parseLink(item.title);
		const channel = parseLink(item.channel);
		const row = createEl('tr');
		const first = createEl('td');
		const who = el('div', 'lv-ledger-who');
		const src = imageSrc(ctx, itemThumbnail(item));
		if (src) {
			const frame = el('div', 'lv-ledger-thumb');
			const img = el('img');
			img.src = src;
			img.alt = '';
			img.loading = 'lazy';
			img.decoding = 'async';
			img.addEventListener('error', () => img.remove());
			softened(ctx, item, img);
			frame.appendChild(img);
			who.appendChild(frame);
		}
		const stack = el('div', 'lv-ledger-stack');
		stack.appendChild(linkNode(title.label || '-', title.href, 'lv-ledger-title'));
		const flags = statusBadges(item);
		if (flags.length) {
			const flagRow = el('div', 'lv-ledger-flags');
			for (const badge of flags) flagRow.appendChild(badge);
			stack.appendChild(flagRow);
		}
		who.appendChild(stack);
		first.appendChild(who);
		row.appendChild(first);
		const chan = createEl('td');
		if (channel.label) chan.appendChild(linkNode(channel.label, channel.href, 'lv-ledger-chan'));
		else chan.appendChild(el('span', 'lv-ledger-date', '-'));
		row.appendChild(chan);
		const published = el('td', 'lv-r');
		published.appendChild(
			item.published ? datePart(ctx, item.published, 'lv-ledger-date') : el('span', 'lv-ledger-date', '-'),
		);
		row.appendChild(published);
		const added = el('td', 'lv-r');
		added.appendChild(datePart(ctx, item.date, 'lv-ledger-date'));
		row.appendChild(added);
		return row;
	};
	mount(tbody, items, rowFor, onPaint, pageSize, host);
}

function mount(
	host: HTMLElement,
	items: Entry[],
	renderOne: (item: ViewItem) => HTMLElement,
	onPaint: (shown: number) => void,
	pageSize: number,
	buttonHost?: HTMLElement,
): void {
	const holder = buttonHost ?? host;
	let shown = 0;
	let more: HTMLButtonElement | null = null;
	const paint = (count: number): void => {
		const end = Math.min(items.length, shown + count);
		for (let i = shown; i < end; i++) host.appendChild(renderOne((items[i] as Entry).item));
		shown = end;
		if (more) {
			more.textContent = `Show more (${items.length - shown})`;
			holder.appendChild(more);
		}
		if (shown >= items.length && more) {
			more.remove();
			more = null;
		}
		onPaint(shown);
	};
	paint(pageSize);
	if (shown < items.length) {
		more = el('button', 'lv-more');
		more.type = 'button';
		more.textContent = `Show more (${items.length - shown})`;
		more.addEventListener('click', () => paint(pageSize));
		holder.appendChild(more);
	}
}

export class NoteViewHost {
	private readonly ctx: Ctx;
	private readonly results: HTMLElement;
	private readonly glass: HTMLElement;
	private readonly search: HTMLInputElement;
	private readonly stats: HTMLElement;
	private readonly scopeOptions: Array<[string, string]>;
	private readonly scopeButton: HTMLButtonElement;
	private readonly scopeLabel: HTMLElement;
	private readonly layoutButtons = new Map<Layout, HTMLButtonElement>();
	private readonly shortsButtons = new Map<ShortsFilter, HTMLButtonElement>();
	private readonly removedButtons = new Map<RemovedFilter, HTMLButtonElement>();
	private shortsWrap: HTMLElement | null = null;
	private removedWrap: HTMLElement | null = null;
	private entries: Entry[] = [];
	private query = '';
	private scopeValue = 'all';
	private searchTimer: number | null = null;

	constructor(
		root: HTMLElement,
		private readonly options: NoteViewHostOptions,
	) {
		root.classList.add('lifeline-views');
		this.ctx = {
			app: options.app,
			plugin: options.plugin,
			sourcePath: options.sourcePath,
			channelsPath: options.channelsPath,
			channels: new Map(),
		};
		const section = noteViewSection(options.kind);
		const noun = noteViewNoun(options.kind);
		const toolbar = el('div', 'lv-toolbar');
		const searchRow = el('div', 'lv-toolbar-row lv-toolbar-search');
		const filterRow = el('div', 'lv-toolbar-row lv-toolbar-filters');

		const glass = el('div', 'lv-glass-wrap');
		this.glass = glass;
		this.search = el('input', 'lv-search');
		this.search.type = 'text';
		this.search.setAttribute('aria-label', `Search ${noun}`);
		glass.appendChild(this.search);
		this.stats = el('div', 'lv-stats');
		glass.appendChild(this.stats);
		searchRow.appendChild(glass);

		this.scopeOptions =
			section === 'channels'
				? [
						['all', 'All fields'],
						['name', 'Name'],
						['handle', 'Handle'],
						['id', 'ID'],
						['country', 'Country'],
						['status', 'Status'],
					]
				: [
						['all', 'All fields'],
						['title', 'Title'],
						['channel', 'Channel'],
						['date', 'Added'],
						['published', 'Published'],
					];
		this.scopeButton = el('button', 'lv-select');
		this.scopeButton.type = 'button';
		this.scopeButton.setAttribute('aria-label', 'Search in');
		this.scopeButton.setAttribute('aria-haspopup', 'menu');
		this.scopeButton.setAttribute('aria-expanded', 'false');
		this.scopeLabel = el('span', 'lv-select-label', 'All fields');
		this.scopeButton.appendChild(this.scopeLabel);
		const chevron = el('span', 'lv-select-chevron');
		chevron.setAttribute('aria-hidden', 'true');
		this.scopeButton.appendChild(chevron);
		this.scopeButton.addEventListener('click', () => this.openScopeMenu());
		filterRow.appendChild(this.scopeButton);
		this.syncPlaceholder();

		const seg = el('div', 'lv-seg');
		seg.setAttribute('role', 'group');
		seg.setAttribute('aria-label', 'Layout');
		for (const [value, label] of LAYOUT_CHOICES) {
			const button = el('button', 'lv-seg-btn', label);
			button.type = 'button';
			button.dataset.layout = value;
			button.addEventListener('click', () => this.applyLayout(value));
			this.layoutButtons.set(value, button);
			seg.appendChild(button);
		}
		filterRow.appendChild(seg);

		if (section === 'playlist') {
			this.shortsWrap = el('div', 'lv-seg');
			this.shortsWrap.setAttribute('role', 'group');
			this.shortsWrap.setAttribute('aria-label', 'Shorts');
			for (const [value, label] of SHORTS_CHOICES) {
				const button = el('button', 'lv-seg-btn', label);
				button.type = 'button';
				button.dataset.shorts = value;
				button.addEventListener('click', () => this.applyShorts(value));
				this.shortsButtons.set(value, button);
				this.shortsWrap.appendChild(button);
			}
			filterRow.appendChild(this.shortsWrap);

			this.removedWrap = el('div', 'lv-seg');
			this.removedWrap.setAttribute('role', 'group');
			this.removedWrap.setAttribute('aria-label', 'Removed');
			for (const [value, label] of REMOVED_CHOICES) {
				const button = el('button', 'lv-seg-btn', label);
				button.type = 'button';
				button.dataset.removed = value;
				button.addEventListener('click', () => this.applyRemoved(value));
				this.removedButtons.set(value, button);
				this.removedWrap.appendChild(button);
			}
			filterRow.appendChild(this.removedWrap);
		}

		const refresh = el('button', 'lv-refresh');
		refresh.type = 'button';
		refresh.setAttribute('aria-label', 'Refresh entries');
		refresh.appendChild(refreshGlyph());
		refresh.addEventListener('click', () => this.options.refresh());
		searchRow.appendChild(refresh);

		toolbar.appendChild(searchRow);
		toolbar.appendChild(filterRow);
		root.appendChild(toolbar);
		this.results = el('div', 'lv-results');
		root.appendChild(this.results);

		this.search.addEventListener('input', () => {
			if (this.searchTimer !== null) window.clearTimeout(this.searchTimer);
			this.searchTimer = window.setTimeout(() => {
				this.query = this.search.value;
				this.render();
			}, 250);
		});

		this.stats.addEventListener('mouseenter', () => {
			this.stats.dataset.hover = '1';
			this.glass.classList.add('lv-stats-hover');
			this.paintStats();
		});
		this.stats.addEventListener('mouseleave', () => {
			delete this.stats.dataset.hover;
			this.glass.classList.remove('lv-stats-hover');
			this.paintStats();
		});
	}

	setData(page: ParsedPage, channelsPage: ParsedPage | null, channelsPath?: string): void {
		if (channelsPath) this.ctx.channelsPath = channelsPath;
		this.entries = buildEntries(page, this.options.kind);
		this.ctx.channels = new Map();
		for (const item of channelsPage?.entries ?? []) {
			const link = parseLink(item.channel);
			if (link.href) this.ctx.channels.set(link.href.trim(), item);
			if (link.label) this.ctx.channels.set(link.label.trim().toLowerCase(), item);
		}
		this.render();
	}

	destroy(): void {
		if (this.searchTimer !== null) window.clearTimeout(this.searchTimer);
		this.searchTimer = null;
	}

	/** Replace the results with a short error line (a failed note read). */
	showError(message: string): void {
		this.results.textContent = '';
		this.results.className = 'lv-results';
		this.results.appendChild(el('div', 'lv-empty', message));
		this.setStats('');
	}

	private syncPlaceholder(): void {
		const current = this.scopeOptions.find(([value]) => value === this.scopeValue);
		const label = current ? current[1] : 'All fields';
		this.scopeLabel.textContent = label;
		const noun =
			this.scopeValue === 'all' ? noteViewNoun(this.options.kind) : label.toLowerCase();
		this.search.placeholder = `Search ${noun}...`;
	}

	private openScopeMenu(): void {
		openDropdownMenu({
			anchor: this.scopeButton,
			options: this.scopeOptions.map(([value, label]) => ({ value, label })),
			value: this.scopeValue,
			onSelect: (value) => {
				this.scopeValue = value;
				this.syncPlaceholder();
				this.render();
			},
		});
	}

	private applyLayout(value: Layout): void {
		this.options.plugin.settings.noteLayouts[this.options.kind] = value;
		void this.options.plugin.saveSettings();
		this.render();
	}

	private applyShorts(value: ShortsFilter): void {
		this.options.plugin.settings.shortsFilter = value;
		void this.options.plugin.saveSettings();
		this.render();
	}

	private applyRemoved(value: RemovedFilter): void {
		this.options.plugin.settings.removedFilter = value;
		void this.options.plugin.saveSettings();
		this.render();
	}

	private render(): void {
		const settings = this.options.plugin.settings;
		const section = noteViewSection(this.options.kind);
		const noun = noteViewNoun(this.options.kind);
		const layout = migrateLayout(settings.noteLayouts[this.options.kind]);
		const shorts = settings.shortsFilter;
		const removed = settings.removedFilter;
		const shortPresent = this.entries.some((entry) => entry.item.short !== undefined);
		const removedPresent = this.entries.some((entry) => entry.removed);
		const shortsActive = shortPresent && shorts !== 'all';
		const removedActive = removedPresent && removed !== 'all';

		for (const [value, button] of this.layoutButtons) {
			button.classList.toggle('on', value === layout);
			button.setAttribute('aria-pressed', value === layout ? 'true' : 'false');
		}
		for (const [value, button] of this.shortsButtons) {
			button.classList.toggle('on', value === shorts);
			button.setAttribute('aria-pressed', value === shorts ? 'true' : 'false');
		}
		for (const [value, button] of this.removedButtons) {
			button.classList.toggle('on', value === removed);
			button.setAttribute('aria-pressed', value === removed ? 'true' : 'false');
		}
		if (this.shortsWrap) this.shortsWrap.style.display = shortPresent ? '' : 'none';
		if (this.removedWrap) this.removedWrap.style.display = removedPresent ? '' : 'none';

		const order = settings.viewSortOrder === 'desc' ? 'desc' : 'asc';
		const pageSize = normalizeViewPageSize(settings.viewPageSize ?? DEFAULT_VIEW_PAGE_SIZE);
		let rows = orderEntries(this.entries, order);
		const query = this.query.trim().toLowerCase();
		if (query) {
			rows = rows.filter((entry) => {
				const scopes = scopesForEntry(entry, this.options.kind);
				if (this.scopeValue === 'all') return scopes.some(([, value]) => value.includes(query));
				const hit = scopes.find(([key]) => key === this.scopeValue);
				return hit != null && hit[1].includes(query);
			});
		}
		if (shortsActive) {
			rows = shorts === 'only' ? rows.filter((entry) => entry.short) : rows.filter((entry) => !entry.short);
		}
		if (removedActive) {
			rows = removed === 'only' ? rows.filter((entry) => entry.removed) : rows.filter((entry) => !entry.removed);
		}

		this.results.textContent = '';
		this.results.className = 'lv-results' + (layout === 'table' ? '' : layout === 'poster' ? ' lv-posters' : ' lv-chips');
		if (rows.length === 0) {
			const empty =
				this.entries.length === 0
					? `No ${noun} synced yet.`
					: query === '' && (shortsActive || removedActive)
						? `No ${noun} match this filter.`
						: 'No entries match your search.';
			this.results.appendChild(el('div', 'lv-empty', empty));
			this.setStats(this.entries.length === 0 ? '' : `Found 0 of ${this.entries.length} ${noun}`);
			return;
		}

		const filtered = query !== '' || shortsActive || removedActive;
		const setStats = (shown: number): void => {
			this.setStats(
				filtered
					? `Found ${rows.length} of ${this.entries.length} ${noun}`
					: `Showing ${shown} of ${this.entries.length} ${noun}`,
			);
		};
		if (section === 'channels') {
			if (layout === 'table') channelsTable(this.ctx, this.results, rows, setStats, pageSize);
			else if (layout === 'poster') {
				mount(this.results, rows, (item) => channelsPosterCard(this.ctx, item), setStats, pageSize);
			} else mount(this.results, rows, (item) => channelsChipRow(this.ctx, item), setStats, pageSize);
		} else if (layout === 'table') {
			videoTable(this.ctx, this.results, rows, setStats, pageSize);
		} else if (layout === 'poster') {
			mount(this.results, rows, (item) => videoPosterCard(this.ctx, item), setStats, pageSize);
		} else {
			mount(this.results, rows, (item) => videoChipRow(this.ctx, item), setStats, pageSize);
		}
	}

	private setStats(text: string): void {
		this.stats.dataset.full = text;
		this.paintStats();
	}

	private paintStats(): void {
		const full = this.stats.dataset.full ?? '';
		if (!full) {
			this.stats.textContent = '';
			return;
		}
		const found = /([0-9]+) of ([0-9]+)/.exec(full);
		this.stats.textContent =
			this.stats.dataset.hover === '1' || !found ? full : `${found[1]} / ${found[2]}`;
	}
}

