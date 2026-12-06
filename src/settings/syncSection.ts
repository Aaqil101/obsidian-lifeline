/**
 * Sync: when the automatic sync runs, how much quota it may spend, and a
 * manual run. The security notes moved to the credentials sub-page, where the
 * thing they describe actually lives.
 *
 * All three rows are `render` definitions rather than native `control` ones:
 * each text field validates before it stores (a half-typed or nonsense number
 * is never written to settings), which is the kind of behaviour a plain
 * control cannot express. The name and desc still live on the definition, so
 * settings search indexes them.
 */
import { type SettingDefinitionGroup, type TextComponent } from 'obsidian';
import { MIN_SYNC_INTERVAL_MINUTES } from './types';
import { renderRow, type SettingsHost } from './ui';

export function syncGroup(host: SettingsHost): SettingDefinitionGroup {
	const { plugin } = host;
	const { settings } = plugin;

	const interval = renderRow(
		'Sync interval (minutes)',
		'While Obsidian is open, Lifeline checks every minute and syncs when the last successful sync is older than this. Minimum 10 minutes. Default 360 (6 hours).',
		(setting) => {
			let committed = settings.syncIntervalMinutes;
			let input: TextComponent | null = null;
			// Commit on blur or Enter, not per keystroke: a half-typed number is
			// never stored, and a value under the minimum is raised to it and
			// shown back in the box instead of being silently kept or rejected.
			const commit = (): void => {
				if (!input) return;
				const typed = input.getValue().trim();
				const raw = Number(typed);
				const next =
					typed === '' || !Number.isFinite(raw)
						? committed
						: Math.max(MIN_SYNC_INTERVAL_MINUTES, Math.round(raw));
				input.setValue(String(next));
				if (next === committed) return;
				committed = next;
				settings.syncIntervalMinutes = next;
				void plugin.saveSettings();
			};
			setting.addText((text) => {
				input = text;
				text.inputEl.type = 'number';
				text.inputEl.min = String(MIN_SYNC_INTERVAL_MINUTES);
				text.inputEl.step = '1';
				text.setPlaceholder('360').setValue(String(committed));
				// Enter means "done", not "newline": blur is what commits.
				text.inputEl.addEventListener('keydown', (event) => {
					if (event.key === 'Enter') text.inputEl.blur();
				});
				text.inputEl.addEventListener('blur', () => commit());
			});
		},
	);

	const quota = renderRow(
		'Quota soft limit',
		'Soft warning per sync run, in quota units. YouTube’s default budget is 10,000 a day and each list call costs 1 unit.',
		(setting) => {
			setting.addText((text) => {
				text.inputEl.type = 'number';
				text.setPlaceholder('8000')
					.setValue(String(settings.quotaSoftLimit))
					.onChange(async (value) => {
						const parsed = Number(value);
						if (Number.isFinite(parsed) && parsed >= 0) {
							settings.quotaSoftLimit = parsed;
							await plugin.saveSettings();
						}
					});
			});
		},
	);

	const syncNow = renderRow(
		'Sync now',
		'Fetch subscriptions and tracked playlists, then refresh the notes immediately.',
		(setting) => {
			setting.addButton((button) =>
				button.setButtonText('Sync now').setCta().onClick(() => {
					void plugin.syncNow();
				}),
			);
		},
	);

	return {
		type: 'group',
		heading: 'Sync',
		cls: 'lifeline-settings-group',
		items: [interval, quota, syncNow],
	};
}
