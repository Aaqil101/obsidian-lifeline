/**
 * Apply one Dashboard mode change in the one place that knows all three
 * surfaces: the note, the workspace tab, and the ribbon/command.
 *
 * Switching to a mode without the tab closes open tabs. Switching to a mode
 * without the note writes the pointer or disabled note only when Dashboard.md
 * already exists, so a user who never had a note does not get one created.
 */
import type LifelinePlugin from '../main';
import { normalizeFolder, outputPaths } from '../markdown';
import { writeDashboardPlaceholderNote } from '../sync';
import { dashboardIncludesNote, dashboardIncludesTab } from './mode';
import { closeDashboardViews, setDashboardRibbonVisible } from './view';

export async function applyDashboardMode(plugin: LifelinePlugin): Promise<void> {
	const mode = plugin.settings.dashboardMode;
	setDashboardRibbonVisible(dashboardIncludesTab(mode));
	if (!dashboardIncludesTab(mode)) closeDashboardViews(plugin.app);

	if (!normalizeFolder(plugin.settings.outputFolder)) {
		plugin.notifyViewsChanged();
		return;
	}

	if (dashboardIncludesNote(mode)) {
		await plugin.createDashboard({ open: false });
		return;
	}

	const path = outputPaths(
		plugin.settings.outputFolder,
		plugin.settings.imagesFolder,
	).dashboard;
	await writeDashboardPlaceholderNote(
		plugin.app.vault,
		path,
		mode === 'tab' ? 'tab' : 'off',
	);
	plugin.notifyViewsChanged();
}
