/**
 * Native parser for the bullet format the sync writes. It reads the same
 * inline fields Dataview indexes, so a hand-edited bullet still reaches the
 * view. Values stay in their written form for links, wiki links, dates, and
 * image fields; the renderer's small helpers understand those strings.
 */
export interface ViewItem {
	text: string;
	title?: string;
	channel?: string;
	date?: string;
	published?: string;
	removed_on?: string;
	thumbnail?: string;
	thumbnail_url?: string;
	avatar?: string;
	avatar_url?: string;
	banner?: string;
	banner_url?: string;
	removed?: boolean;
	short?: boolean;
	sensitive?: boolean;
	blocked?: boolean;
	upcoming?: boolean;
	live?: boolean;
	duration?: number;
	subscribers?: number;
	videos?: number;
	views?: number;
	handle?: string;
	id?: string;
	country?: string;
	status?: string;
	subscribed_on?: string;
	first_seen?: string;
	last_seen?: string;
}

export interface ParsedPage {
	path: string;
	name: string;
	mtime: number;
	size: number;
	frontmatter: Record<string, unknown>;
	entries: ViewItem[];
}

type FieldValue = string | number | boolean;

function coerce(value: string): FieldValue {
	if (value === 'true') return true;
	if (value === 'false') return false;
	if (/^-?\d+$/.test(value)) {
		const n = Number(value);
		if (Number.isFinite(n)) return n;
	}
	return value;
}

/** Split one bullet into its inline fields and its remaining text. */
function splitFields(line: string): { fields: Record<string, FieldValue>; text: string } {
	const body = line.replace(/^[-*+] /, '');
	const fields: Record<string, FieldValue> = {};
	let plain = '';
	let i = 0;
	while (i < body.length) {
		if (body[i] !== '[') {
			plain += body[i];
			i++;
			continue;
		}
		const rest = body.slice(i);
		const keyMatch = /^\[([a-z][a-z0-9_]*)::\s/.exec(rest);
		if (!keyMatch) {
			plain += body[i];
			i++;
			continue;
		}
		const key = keyMatch[1] as string;
		let j = i + keyMatch[0].length;
		let value = '';
		let depth = 0;
		let closed = false;
		while (j < body.length) {
			const ch = body[j] as string;
			if (ch === '[') depth++;
			else if (ch === ']') {
				if (depth === 0) {
					closed = true;
					break;
				}
				depth--;
			}
			value += ch;
			j++;
		}
		if (!closed) {
			plain += body[i];
			i++;
			continue;
		}
		fields[key] = coerce(value.trim());
		i = j + 1;
		if (body[i] === ' ') i++;
	}
	return { fields, text: plain.trim() };
}

/** Parse every bullet in a note body, in document order. */
export function parseBullets(content: string): ViewItem[] {
	const entries: ViewItem[] = [];
	for (const line of content.split('\n')) {
		if (!/^[-*+] /.test(line)) continue;
		const { fields, text } = splitFields(line);
		entries.push({ ...fields, text });
	}
	return entries;
}

/** Parse a note body into the page shape the renderer consumes. */
export function parseNote(
	path: string,
	content: string,
	stat: { mtime: number; size: number },
	frontmatter: Record<string, unknown>,
): ParsedPage {
	const name = path.replace(/^.*\//, '').replace(/\.md$/i, '');
	return {
		path,
		name,
		mtime: stat.mtime,
		size: stat.size,
		frontmatter,
		entries: parseBullets(content),
	};
}
