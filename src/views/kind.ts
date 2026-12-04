/**
 * The five native note-view kinds, their fence languages, and the shared
 * paging bounds. Kept away from the settings UI so the parser, renderer, and
 * blocks can import them without pulling in the settings tab.
 */
export type NoteViewKind = 'channels' | 'playlists' | 'watchlater' | 'liked' | 'likedmusic';

/** Every kind, in note-write order. */
export const NOTE_VIEW_KINDS: NoteViewKind[] = [
	'channels',
	'playlists',
	'watchlater',
	'liked',
	'likedmusic',
];

/** Code-block language each note uses for its native view. */
export const NOTE_VIEW_FENCES: Record<NoteViewKind, string> = {
	channels: 'lifeline-channels',
	playlists: 'lifeline-playlists',
	watchlater: 'lifeline-watchlater',
	liked: 'lifeline-liked',
	likedmusic: 'lifeline-liked-music',
};

/** The two shapes the renderer draws. */
export type NoteViewSection = 'channels' | 'playlist';

export function noteViewSection(kind: NoteViewKind): NoteViewSection {
	return kind === 'channels' ? 'channels' : 'playlist';
}

/** What one row is called in the count and empty-state copy. */
export function noteViewNoun(kind: NoteViewKind): string {
	return noteViewSection(kind) === 'channels' ? 'channels' : 'videos';
}

/** One native fence for a note body. */
export function noteViewBlock(kind: NoteViewKind): string {
	return ['```' + NOTE_VIEW_FENCES[kind], '```'].join('\n');
}

export const DEFAULT_VIEW_PAGE_SIZE = 10;
export const MIN_VIEW_PAGE_SIZE = 1;
export const MAX_VIEW_PAGE_SIZE = 1000;

/** Clamp a stored or typed page size; anything unusable uses the default. */
export function normalizeViewPageSize(value: unknown): number {
	const raw = typeof value === 'string' ? value.trim() : value;
	if (raw == null || raw === '') return DEFAULT_VIEW_PAGE_SIZE;
	const n = typeof raw === 'number' ? raw : Number(raw);
	if (!Number.isFinite(n)) return DEFAULT_VIEW_PAGE_SIZE;
	return Math.min(MAX_VIEW_PAGE_SIZE, Math.max(MIN_VIEW_PAGE_SIZE, Math.floor(n)));
}
