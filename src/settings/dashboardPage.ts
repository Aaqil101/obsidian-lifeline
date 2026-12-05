/**
 * Dashboard sub-page: one Dashboard location choice plus the section checklist.
 * The heading shows only the actions the current mode allows: **Open dashboard
 * tab** for Tab and **Write dashboard note now** for Note.
 *
 * The dashboard is native now, so the mode no longer needs Dataview and the
 * section rows do not rewrite the note: the open block and the optional tab
 * read settings live and repaint on the shared change signal.
 *
 * No reset button: the section defaults are one all-on state, not worth a
 * control.
 *
 * The Hero banner row and the Banner crop row do not rewrite the note: both
 * values are read live by the native block and view, so changing either takes
 * effect on the dashboard already on screen with no sync.
 */
import { Setting } from 'obsidian';
import { applyDashboardMode } from '../dashboard/apply';
import {
	DASHBOARD_MODE_OPTIONS,
	dashboardIncludesNote,
	dashboardIncludesTab,
	normalizeDashboardMode,
} from '../dashboard/mode';
import { openDashboard } from '../dashboard/open';
import { heroChannelSetting } from './channelPicker';
import { heroFocusSetting } from './heroFocus';
import { DASHBOARD_LIMIT_ROWS, DASHBOARD_ROWS } from './types';
import { group, menuDropdown, pageIntro, type SettingsHost } from './ui';

export function renderDashboardPage(host: SettingsHost, containerEl: HTMLElement): void {
	const { plugin } = host;
	const { settings } = plugin;

	pageIntro(
		containerEl,
		'Choose where the dashboard opens and which panels it draws. The dashboard is native, so no script or styles folder is needed.',
	);

	const dashboardCard = group(
		containerEl,
		'Dashboard',
		'Where the dashboard opens, and which heading actions it offers.',
		(heading) => {
			if (dashboardIncludesTab(settings.dashboardMode)) {
				heading.addExtraButton((button) =>
					button
						.setIcon('layout-dashboard')
						.setTooltip('Open dashboard tab')
						.onClick(() => {
							void openDashboard(plugin);
						}),
				);
			}
			if (dashboardIncludesNote(settings.dashboardMode)) {
				heading.addExtraButton((button) =>
					button
						.setIcon('refresh-cw')
						.setTooltip('Write dashboard note now')
						.onClick(() => {
							void plugin.createDashboard();
						}),
				);
			}
		},
	);

	const dashboardSetting = new Setting(dashboardCard)
		.setName('Dashboard location')
		.setDesc(
			'Choose where the dashboard opens. Note writes Dashboard.md and refreshes it after every sync. Tab opens a workspace tab. Off hides it. The dashboard is native, so no script or styles folder is needed.',
		);
	menuDropdown(dashboardSetting, DASHBOARD_MODE_OPTIONS, settings.dashboardMode, async (value) => {
		const mode = normalizeDashboardMode(value);
		if (mode === settings.dashboardMode) return;
		settings.dashboardMode = mode;
		await plugin.saveSettings();
		await applyDashboardMode(plugin);
		host.refresh();
	});

	// The crop preview lives under the pick row and follows it, so the pick
	// row is given a hook that repoints the preview instead of the whole page
	// re-rendering (which would drop the settings scroll position).
	const heroCard = group(
		containerEl,
		'Hero banner',
		'The full-bleed banner at the top of the dashboard. Both rows are read live, so changes need no sync.',
	);
	let repointCrop: ((url: string) => void) | null = null;
	heroChannelSetting(heroCard, {
		app: plugin.app,
		name: 'Hero banner',
		desc: 'Show one channel\'s banner full-bleed across the dashboard hero. Leave empty, or pick a channel without a banner, for the default mosaic of top channels. Read live by the open dashboard, so no sync is needed.',
		value: settings.dashboardHeroChannel,
		placeholder: 'Top channels by default',
		channels: () => Object.values(plugin.state.channels),
		commit: async (url) => {
			settings.dashboardHeroChannel = url;
			await plugin.saveSettings();
			// The native block reads this live and repaints on the save.
		},
		onPick: (url) => repointCrop?.(url),
	});

	const showCrop = heroFocusSetting(heroCard, {
		plugin,
		name: 'Banner crop',
		desc: 'Which part of the banner the hero keeps: a banner is much wider than the hero, so the rest is cropped away. Select a point on the preview, or focus it and use the arrow keys (Shift for larger steps, Home to recenter). Read live, like the pick itself.',
		commit: async (focus) => {
			settings.dashboardHeroFocus = focus;
			await plugin.saveSettings();
			// The native block reads this live and repaints on the save.
		},
	});
	repointCrop = showCrop;
	showCrop(settings.dashboardHeroChannel);

	const panelsCard = group(
		containerEl,
		'Panels',
		'Which panels the dashboard draws, and how many rows each list keeps.',
	);

	for (const row of DASHBOARD_ROWS) {
		new Setting(panelsCard).setName(row.name).addToggle((toggle) => {
			const key = row.key;
			toggle.setValue(settings.dashboardSections[key]).onChange(async (on) => {
				settings.dashboardSections[key] = on;
				await plugin.saveSettings();
				// The native block reads the checklist live; the save above
				// repaints it, so there is no note to rewrite here.
			});
		});
	}

	for (const row of DASHBOARD_LIMIT_ROWS) {
		new Setting(panelsCard).setName(row.name).setDesc(row.desc).addText((text) => {
			text.inputEl.type = 'number';
			text.inputEl.min = '1';
			text.inputEl.max = '100';
			text.inputEl.step = '1';
			text.setValue(String(settings.dashboardLimits[row.key]));
			const commit = async (): Promise<void> => {
				const key = row.key;
			const next = Math.max(1, Math.min(100, Math.floor(Number(text.getValue()))));
				text.setValue(String(next));
				if (next === settings.dashboardLimits[key]) return;
				settings.dashboardLimits[key] = next;
				await plugin.saveSettings();
			};
			text.inputEl.addEventListener('blur', () => {
				void commit();
			});
			text.inputEl.addEventListener('keydown', (event) => {
				if (event.key !== 'Enter') return;
				event.preventDefault();
				text.inputEl.blur();
			});
		});
	}
}
