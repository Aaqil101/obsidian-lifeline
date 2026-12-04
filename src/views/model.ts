/**
 * Row helpers shared by the native note-view renderer: links, dates, images,
 * search scopes, and the sortable entry wrapper.
 */
import type { ViewItem, ParsedPage } from './parse';
import type { NoteViewKind, NoteViewSection } from './kind';
import { noteViewSection } from './kind';

export interface LinkValue {
	label: string;
	href: string;
}

export interface DateValue {
	/** The yyyy-MM-dd text to display. */
	text: string;
	/** The wiki target when the bullet wrote a journal link, else null. */
	target: string | null;
}

export interface ImageValue {
	local: boolean;
	target: string;
	remote: string;
}

/** "[Label](href)" into {label, href}; plain text keeps its label. */
export function parseLink(value: string | undefined): LinkValue {
	const text = value == null ? '' : String(value);
	const strict = /^\s*\[([^\]]*)\]\(([^)]+)\)/.exec(text);
	if (strict) return { label: strict[1] as string, href: strict[2] as string };
	const nested = /^\s*\[(.*)\]\(([^)]+)\)/.exec(text);
	return nested
		? { label: nested[1] as string, href: nested[2] as string }
		: { label: text, href: '' };
}

/** The yyyy-MM-dd part of a written date, or ''. */
export function dateText(value: string | undefined): string {
	if (value == null || value === '') return '';
	const raw = String(value).trim();
	const found = /(\d{4})-(\d{2})-(\d{2})/.exec(raw);
	return found ? found[0] : raw;
}

/** A date field, keeping whether it was written as a journal wiki link. */
export function parseDate(value: string | undefined): DateValue | null {
	if (value == null || value === '') return null;
	const raw = String(value).trim();
	const wiki = /^\[\[([^\]|]+)(?:\|[^\]]*)?\]\]$/.exec(raw);
	const target = wiki ? (wiki[1] as string) : null;
	const text = dateText(raw);
	return text ? { text, target } : null;
}

function imageTarget(value: string | undefined): string {
	if (value == null) return '';
	const raw = String(value).trim();
	const wiki = /^\[\[([^\]|]+)(?:\|[^\]]*)?\]\]$/.exec(raw);
	return (wiki ? (wiki[1] as string) : raw).trim();
}

/** The image fields a bullet carries, local file first with remote fallback. */
export function imageValue(
	item: ViewItem,
	localKey: 'avatar' | 'thumbnail' | 'banner',
	remoteKey: 'avatar_url' | 'thumbnail_url' | 'banner_url',
): ImageValue | null {
	const local = imageTarget(item[localKey]);
	const remote = imageTarget(item[remoteKey]);
	if (local) return { local: true, target: local, remote };
	if (remote) return { local: false, target: remote, remote: '' };
	return null;
}

export function itemImage(item: ViewItem): ImageValue | null {
	const avatar = imageValue(item, 'avatar', 'avatar_url');
	if (avatar) return avatar;
	const thumbnail = imageValue(item, 'thumbnail', 'thumbnail_url');
	if (thumbnail) return thumbnail;
	return legacyImage(item);
}

export function itemBanner(item: ViewItem): ImageValue | null {
	return imageValue(item, 'banner', 'banner_url');
}

export function itemThumbnail(item: ViewItem): ImageValue | null {
	const thumbnail = imageValue(item, 'thumbnail', 'thumbnail_url');
	return thumbnail ?? legacyImage(item);
}

function legacyImage(item: ViewItem): ImageValue | null {
	const text = item.text ? String(item.text) : '';
	const local = /!\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/.exec(text);
	if (local) return { local: true, target: (local[1] as string).trim(), remote: '' };
	const remote = /!\[\]\(([^)]+)\)/.exec(text);
	if (remote) return { local: false, target: remote[1] as string, remote: '' };
	return null;
}

export function isTrue(value: unknown): boolean {
	return value === true || String(value).toLowerCase() === 'true';
}

export function fmtShort(value: number | null | undefined): string {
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

export interface Entry {
	item: ViewItem;
	key: string;
	short: boolean;
	removed: boolean;
	scopes: Array<[string, string]> | null;
}

function sortKey(item: ViewItem, section: NoteViewSection): string {
	const value = section === 'channels' ? item.subscribed_on : item.date;
	return dateText(value);
}

function scopesFor(item: ViewItem, section: NoteViewSection): Array<[string, string]> {
	if (section === 'channels') {
		return [
			['name', parseLink(item.channel).label],
			['handle', item.handle == null ? '' : String(item.handle)],
			['id', item.id == null ? '' : String(item.id)],
			['country', item.country == null ? '' : String(item.country)],
			['status', item.status == null ? '' : String(item.status)],
		];
	}
	return [
		['title', parseLink(item.title).label],
		['channel', parseLink(item.channel).label],
		['date', dateText(item.date)],
		['published', dateText(item.published)],
	];
}

/** Build indexed rows from a parsed note, keeping only this view's shape. */
export function buildEntries(page: ParsedPage, kind: NoteViewKind): Entry[] {
	const section = noteViewSection(kind);
	return page.entries
		.filter((item) =>
			section === 'channels'
				? item.channel != null && item.title == null
				: item.title != null,
		)
		.map((item) => ({
			item,
			key: sortKey(item, section),
			short: isTrue(item.short),
			removed: isTrue(item.removed),
			scopes: null,
		}));
}

/** Sort dated rows by their cached key, undated rows last. The stored names
 *  are historical: `asc` means newest first and `desc` oldest first, matching
 *  the labels and values already saved in data.json. */
export function orderEntries(entries: Entry[], order: 'asc' | 'desc'): Entry[] {
	const dated = entries.filter((entry) => entry.key !== '');
	const undated = entries.filter((entry) => entry.key === '');
	dated.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
	if (order === 'asc') dated.reverse();
	return dated.concat(undated);
}

export function scopesForEntry(entry: Entry, kind: NoteViewKind): Array<[string, string]> {
	if (!entry.scopes) {
		entry.scopes = scopesFor(entry.item, noteViewSection(kind)).map(([key, value]) => [
			key,
			String(value).toLowerCase(),
		]);
	}
	return entry.scopes;
}
