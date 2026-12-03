/**
 * Pure dashboard model: current state + settings -> the rows the native
 * dashboard draws. No vault access here; local image paths are only named, and
 * the renderer resolves them against the vault (falling back to the remote URL).
 *
 * This replaces the old dv.pages() queries. The dashboard is state-derived, so
 * it updates as soon as a sync finishes instead of waiting for note re-renders.
 */
import {
	allowsLocalThumbnail,
	channelBannerImageBase,
	channelImageBase,
	outputPaths,
	videoImageBase,
	videoThumbnailUrl,
	type OutputPaths,
} from '../markdown';
import { archivedCount, archivedTotal, type PurgedState } from '../purgedState';
import { normalizeHeroFocus, resolveRemovedMode, type LifelineSettings } from '../settings/types';
import { isSystemPlaylistId } from '../systemPlaylists';
import type {
	DashboardLimits,
	DashboardSections,
	PlaylistRecord,
	RemovedVideosMode,
	SyncState,
	SyncStatus,
	VideoRecord,
} from '../types';

/** A downloaded file to try first, with the remote URL as the fallback. */
export interface ImageRef {
	local: string | null;
	remote: string | null;
}

export interface DashboardVideo {
	id: string;
	title: string;
	titleUrl: string;
	channelTitle: string;
	channelUrl: string;
	/** Date added (YYYY-MM-DD). */
	date: string;
	thumbnail: ImageRef | null;
	blurred: boolean;
	short: boolean;
	/** Whether the sync classified this video at all (short true or false). */
	shortKnown: boolean;
}

export interface DashboardPlaylist {
	id: string;
	/** Note file base name, which is what the old dashboard displayed. */
	name: string;
	path: string;
	/** Watchable videos (not removed, not unavailable). */
	count: number;
	newest: string;
	newestItem: DashboardVideo | null;
	unavailable: number;
	/** Removed videos hidden by Count only mode, including archived entries. */
	removedHidden: number;
	removedMode: RemovedVideosMode;
}

export interface DashboardChannel {
	id: string;
	title: string;
	url: string;
	handle?: string;
	subscribers?: number;
	videos?: number;
	avatar: ImageRef | null;
	banner: ImageRef | null;
}

export type DashboardFeedItem =
	| { kind: 'playlist'; date: string; playlist: string; path: string; count: number }
	| { kind: 'video'; date: string; playlist: string; path: string; video: DashboardVideo };

export interface DashboardAttention {
	name: string;
	path: string;
	un: number;
	rm: number;
}

export interface DashboardModel {
	paths: OutputPaths;
	status: SyncStatus | null;
	lastSyncAt: number | null;
	/** Last-sync day (YYYY-MM-DD), or null before the first sync. */
	since: string | null;
	channels: DashboardChannel[];
	playlists: DashboardPlaylist[];
	/** Already filtered by the live Shorts setting, newest first. */
	feed: DashboardFeedItem[];
	attention: DashboardAttention[];
	counts: {
		channels: number;
		playlists: number;
		videos: number;
		hidden: number;
		archived: number;
		newSince: number;
	};
	heroPickUrl: string;
	heroFocus: { x: number; y: number };
	channelsPath: string;
	watchLaterPath: string;
	sections: DashboardSections;
	limits: DashboardLimits;
}

export interface BuildDashboardInput {
	state: SyncState;
	purged: PurgedState;
	settings: LifelineSettings;
	/** Tracked ids before system-list filtering. Null settings means track all. */
	trackedIds?: Iterable<string> | null;
}

const MIN_LIMIT = 1;
const MAX_LIMIT = 100;

function limit(value: unknown, fallback: number): number {
	const n = Number(value);
	if (!Number.isFinite(n)) return fallback;
	return Math.min(MAX_LIMIT, Math.max(MIN_LIMIT, Math.floor(n)));
}

/** Local calendar day, the same shape renderDashboardNote bakes as `since`. */
function dayString(date: Date): string {
	const pad2 = (n: number): string => String(n).padStart(2, '0');
	return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function channelImage(
	settings: LifelineSettings,
	paths: OutputPaths,
	kind: 'avatar' | 'banner',
	title: string,
	id: string,
	remote: string | undefined,
): ImageRef | null {
	const mode = settings.channelAvatars;
	if (mode === 'off' || !settings.channelsFields[kind]) return null;
	if (mode === 'link') return remote ? { local: null, remote } : null;
	const base =
		kind === 'avatar' ? channelImageBase(title, id) : channelBannerImageBase(title, id);
	const folder = kind === 'avatar' ? paths.avatars : paths.banners;
	return { local: `${folder}/${base}.jpg`, remote: remote ?? null };
}

function videoImage(
	settings: LifelineSettings,
	paths: OutputPaths,
	record: PlaylistRecord,
	videoId: string,
	video: VideoRecord,
): ImageRef | null {
	if (settings.videoThumbnails === 'off') return null;
	const shortsOn = settings.shortsDetection !== 'off';
	const local =
		settings.videoThumbnails === 'download' && allowsLocalThumbnail(video, shortsOn)
			? `${paths.thumbnails}/${record.fileName}/${videoImageBase(video.channelTitle, video.title, videoId)}.jpg`
			: null;
	return { local, remote: videoThumbnailUrl(videoId) };
}

function videoRow(
	settings: LifelineSettings,
	paths: OutputPaths,
	record: PlaylistRecord,
	videoId: string,
	video: VideoRecord,
): DashboardVideo {
	const shortsOn = settings.shortsDetection !== 'off';
	const shortKnown = shortsOn && typeof video.short === 'boolean';
	const blurred =
		settings.blurredThumbnailVideos.includes(videoId) ||
		(video.ageRestricted === true && settings.blurAgeRestricted);
	return {
		id: videoId,
		title: video.title,
		titleUrl: `https://www.youtube.com/watch?v=${videoId}`,
		channelTitle: video.channelTitle || 'unknown channel',
		channelUrl: video.channelId ? `https://www.youtube.com/channel/${video.channelId}` : '',
		date: video.dateAdded,
		thumbnail: videoImage(settings, paths, record, videoId, video),
		blurred,
		short: shortsOn && video.short === true,
		shortKnown,
	};
}

/**
 * Build everything the dashboard draws. `trackedIds` is optional: settings are
 * the normal source, but sync.ts already has the run's working set and passes
 * it so the dashboard matches the notes written in that run.
 */
export function buildDashboardModel(input: BuildDashboardInput): DashboardModel {
	const { state, purged, settings } = input;
	const paths = outputPaths(settings.outputFolder, settings.imagesFolder);
	const tracked = new Set<string>(
		input.trackedIds ??
			(settings.trackedPlaylists === null
				? Object.keys(state.playlists)
				: [...(settings.trackedPlaylists ?? [])]),
	);
	if (settings.watchLaterPlaylistId) tracked.add(settings.watchLaterPlaylistId);
	const playlistIds = [...tracked].filter((id) => !isSystemPlaylistId(id));

	const lastSync = state.lastSync;
	const since = lastSync ? dayString(new Date(lastSync.at)) : null;

	const channels: DashboardChannel[] = Object.entries(state.channels)
		.map(([id, channel]) => ({
			id,
			title: channel.title,
			url: channel.url,
			// The dashboard used to read these from the Channels.md bullets, so
			// a field toggle that drops the bullet field must drop it here too.
			handle: settings.channelsFields.handle ? channel.handle : undefined,
			subscribers: settings.channelsFields.subscribers
				? channel.subscribers
				: undefined,
			videos: settings.channelsFields.videos ? channel.videoCount : undefined,
			avatar: channelImage(settings, paths, 'avatar', channel.title, id, channel.avatar),
			banner: channelImage(settings, paths, 'banner', channel.title, id, channel.banner),
		}))
		.sort(
			(a, b) =>
				(b.subscribers ?? 0) - (a.subscribers ?? 0) || a.title.localeCompare(b.title),
		);

	const playlists: DashboardPlaylist[] = [];
	const feed: DashboardFeedItem[] = [];
	for (const id of playlistIds) {
		const record = state.playlists[id];
		if (!record) continue;
		const path =
			id === settings.watchLaterPlaylistId
				? paths.watchLater
				: `${paths.playlistsFolder}/${record.fileName}.md`;
		// Watch Later.md is fixed even when the upstream playlist title differs;
		// the old dashboard showed the note name, not the playlist title.
		const noteName = id === settings.watchLaterPlaylistId ? 'Watch Later' : record.fileName;
		const removedMode = resolveRemovedMode(settings, id);
		let liveCount = 0;
		let newestId = '';
		let newestVideo: VideoRecord | null = null;
		let newestDate = '';
		let unavailable = 0;
		let removed = 0;
		for (const [videoId, video] of Object.entries(record.videos)) {
			if (video.removed) {
				removed++;
				continue;
			}
			if (video.unavailable) {
				unavailable++;
				continue;
			}
			liveCount++;
			if (video.dateAdded > newestDate) {
				newestDate = video.dateAdded;
				newestId = videoId;
				newestVideo = video;
			}
			if (since && video.dateAdded >= since) {
				feed.push({
					kind: 'video',
					date: video.dateAdded,
					playlist: noteName,
					path,
					video: videoRow(settings, paths, record, videoId, video),
				});
			}
		}
		const newestItem =
			newestVideo && newestId
				? videoRow(settings, paths, record, newestId, newestVideo)
				: null;
		const archived = archivedCount(purged, state, id);
		const removedHidden = removedMode === 'count' ? removed + archived : 0;
		playlists.push({
			id,
			name: noteName,
			path,
			count: liveCount,
			newest: newestItem?.date ?? '',
			newestItem,
			unavailable,
			removedHidden,
			removedMode,
		});

		if (since && record.addedOn && record.addedOn >= since) {
			feed.push({
				kind: 'playlist',
				date: record.addedOn,
				playlist: record.title,
				path,
				count: Object.keys(record.videos).length,
			});
		}
	}

	const hasShortField = feed.some((item) => item.kind === 'video' && item.video.shortKnown);
	const shortsFilter = settings.shortsFilter;
	const visibleFeed =
		hasShortField && shortsFilter !== 'all'
			? feed.filter(
					(item) =>
						item.kind === 'playlist' ||
						(shortsFilter === 'only' ? item.video.short : !item.video.short),
				)
			: feed;
	visibleFeed.sort((a, b) => b.date.localeCompare(a.date));

	const attention: DashboardAttention[] = playlists
		.filter((playlist) => playlist.unavailable + playlist.removedHidden > 0)
		.map((playlist) => ({
			name: playlist.name,
			path: playlist.path,
			un: playlist.unavailable,
			rm: playlist.removedHidden,
		}))
		.sort(
			(a, b) =>
				b.un + b.rm - (a.un + a.rm) || a.name.localeCompare(b.name),
		);

	const videos = playlists.reduce((sum, playlist) => sum + playlist.count, 0);
	const hidden = attention.reduce((sum, row) => sum + row.un + row.rm, 0);
	const archived = archivedTotal(purged, state, playlistIds);

	return {
		paths,
		status: lastSync?.status ?? null,
		lastSyncAt: lastSync?.at ?? null,
		since,
		channels,
		playlists,
		feed: visibleFeed,
		attention,
		counts: {
			channels: channels.length,
			playlists: playlists.length,
			videos,
			hidden,
			archived,
			newSince: visibleFeed.length,
		},
		heroPickUrl: settings.dashboardHeroChannel.trim(),
		heroFocus: normalizeHeroFocus(settings.dashboardHeroFocus),
		channelsPath: paths.channels,
		watchLaterPath: paths.watchLater,
		sections: settings.dashboardSections,
		limits: {
			feed: limit(settings.dashboardLimits.feed, 8),
			attention: limit(settings.dashboardLimits.attention, 6),
			cards: limit(settings.dashboardLimits.cards, 6),
			channels: limit(settings.dashboardLimits.channels, 10),
		},
	};
}
