/**
 * One place that turns the live plugin into a dashboard model, shared by the
 * note block and the workspace view so their counts and rows cannot drift.
 */
import type LifelinePlugin from '../main';
import { buildDashboardModel, type DashboardModel } from './model';

export function buildDashboardForPlugin(plugin: LifelinePlugin): DashboardModel {
	const { settings, state } = plugin;
	const tracked =
		settings.trackedPlaylists === null
			? Object.keys(state.playlists)
			: [...settings.trackedPlaylists];
	if (settings.watchLaterPlaylistId) tracked.push(settings.watchLaterPlaylistId);
	return buildDashboardModel({
		state,
		purged: plugin.purgedState,
		settings,
		trackedIds: tracked,
	});
}
