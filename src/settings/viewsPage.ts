/**
 * Views in notes sub-page: the opt-in native views (the master toggle), the
 * five per-note layout pickers, and the items-per-page count.
 *
 * The layout rows and the page size are read live by the views at render time,
 * so changing them needs no sync. The toggle does need one: it writes or strips
 * the native fences, so it is the only row here that rewrites anything.
 */
import { Notice, Setting } from 'obsidian';
import {
	DEFAULT_NOTE_LAYOUTS,
	DEFAULT_REMOVED_FILTER,
	DEFAULT_SHORTS_FILTER,
	LAYOUT_ROWS,
	NOTE_LAYOUT_OPTIONS_BY_KIND,
	REMOVED_FILTER_OPTIONS,
	SHORTS_FILTER_OPTIONS,
	VIEW_SORT_OPTIONS,
} from './types';
import { MAX_VIEW_PAGE_SIZE, MIN_VIEW_PAGE_SIZE, normalizeViewPageSize } from '../views/kind';
import { removeNoteViews } from '../sync';
import { group, menuDropdown, pageIntro, type SettingsHost } from './ui';

export function renderViewsPage(host: SettingsHost, containerEl: HTMLElement): void {
	const { plugin } = host;
	const { settings } = plugin;

	pageIntro(
		containerEl,
		'Draw live views in place of the entries in your notes, and choose how each one looks. Every option except the master toggle is read at render time, so no sync is needed.',
	);

	const viewsCard = group(
		containerEl,
		'Views in notes',
		'A live view in place of the entries, with the data kept in a companion note beside it. Each note type can use its own layout.',
	);

	// Opt-in native views. Turning the toggle off strips the fences from the
	// notes and folds the companion data notes back immediately. Turning it on
	// needs the next sync to write the fences.
	new Setting(viewsCard)
		.setName('Views in notes')
		.setDesc(
			'Draw a live view in place of the entries in each note, with search and a layout picker, and keep the entries in a companion data note beside it. No community plugin, script folder, or styles folder is needed. Changes apply on the next sync, and an old install is migrated once on launch.',
		)
		.addToggle((toggle) =>
			toggle.setValue(settings.noteViews).onChange(async (on) => {
				settings.noteViews = on;
				await plugin.saveSettings();
				if (!on) {
					try {
						await removeNoteViews(plugin);
					} catch (err) {
						console.error('Lifeline: could not remove the note views', err);
						new Notice('Could not remove every view from the notes.');
					}
				}
				host.refresh();
			}),
		);

	// Layout rows. Live while the toggle is off but described as inactive
	// rather than disabled, so a choice made with views off survives and is
	// still there when they come back on. No rewrite on change: each view
	// reads its own layout out of the live plugin settings at render time, so
	// the next re-render of an open note picks the new value up with no sync
	// or note rewrite.
	const layoutsCard = group(
		containerEl,
		'Layouts',
		'Poster, Chips, or Table for each note type. A layout picked in a note toolbar lands in the same setting.',
	);

	for (const row of LAYOUT_ROWS) {
		const setting = new Setting(layoutsCard)
			.setName(row.name)
			.setDesc(settings.noteViews ? row.desc : `${row.desc} Only applies while Views in notes is on.`);
		// Every kind offers the same three layouts; the lists stay per kind so
		// the value written is always one this kind's script can render.
		const options = NOTE_LAYOUT_OPTIONS_BY_KIND[row.key];
		menuDropdown(setting, options, settings.noteLayouts[row.key], async (value) => {
			settings.noteLayouts[row.key] = options.some((option) => option.value === value)
				? value
				: DEFAULT_NOTE_LAYOUTS[row.key];
			await plugin.saveSettings();
		});
	}

	// Order the entries are drawn in, by date. Read live at render time like the
	// layouts, so no sync is needed.
	const displayCard = group(
		containerEl,
		'Display',
		'Ordering, Shorts, removed videos, and paging for every view.',
	);
	const sortDesc =
		'Order of the channels or videos in every view, by the date each one was subscribed or added. Newest first lists the most recent date at the top; oldest first lists the earliest. Entries without a date go last.';
	const sortSetting = new Setting(displayCard)
		.setName('Sort order')
		.setDesc(settings.noteViews ? sortDesc : `${sortDesc} Only applies while Views in notes is on.`);
	menuDropdown(sortSetting, VIEW_SORT_OPTIONS, settings.viewSortOrder, async (value) => {
		settings.viewSortOrder = value === 'desc' ? 'desc' : 'asc';
		await plugin.saveSettings();
	});

	// Shorts in views: one setting for the four video layouts and the
	// dashboard feed, read live at render time. It only draws a difference once
	// a bullet carries a short field, which Identify Shorts writes, so the row
	// points there for anyone who sets this first.
	const shortsDesc =
		'What the video views and the dashboard new-since-sync feed show: Everything (the default), Videos only, or Shorts only. The control in each video view changes this too. Read at render time, so no sync is needed. Only bullets classified by Identify Shorts carry the field this filters on.';
	const shortsSetting = new Setting(displayCard)
		.setName('Shorts in views')
		.setDesc(settings.noteViews ? shortsDesc : `${shortsDesc} Only applies while Views in notes is on.`);
	menuDropdown(shortsSetting, SHORTS_FILTER_OPTIONS, settings.shortsFilter, async (value) => {
		settings.shortsFilter =
			SHORTS_FILTER_OPTIONS.find((option) => option.value === value)?.value ?? DEFAULT_SHORTS_FILTER;
		await plugin.saveSettings();
	});

	// Removed in views: what the four video layouts do with the removed
	// bullets a Keep-mode note carries. Hidden by default, which is how the
	// views behaved before this control existed. Read live, so no sync is
	// needed, and the control in each video view changes this too.
	const removedDesc =
		'What the video views show for videos that left a playlist: Everything, Hide removed (the default), or Only removed. The views never draw a purged entry, because it is no longer in the note. The control in each video view changes this too. Read at render time, so no sync is needed.';
	const removedSetting = new Setting(displayCard)
		.setName('Removed in views')
		.setDesc(settings.noteViews ? removedDesc : `${removedDesc} Only applies while Views in notes is on.`);
	menuDropdown(removedSetting, REMOVED_FILTER_OPTIONS, settings.removedFilter, async (value) => {
		settings.removedFilter =
			REMOVED_FILTER_OPTIONS.find((option) => option.value === value)?.value ?? DEFAULT_REMOVED_FILTER;
		await plugin.saveSettings();
	});

	// How many entries each view paints before a Show more button. Committed on
	// blur or Enter rather than per keystroke, so a half-typed number never
	// becomes the page size; the value is clamped and written back into the
	// field either way.
	new Setting(displayCard)
		.setName('Items per page')
		.setDesc(
			settings.noteViews
				? 'How many channels or videos each layout draws before a Show more button. Applies on the next view render.'
				: 'How many channels or videos each layout draws before a Show more button. Only applies while Views in notes is on.',
		)
		.addText((text) => {
			text.inputEl.type = 'number';
			text.inputEl.min = String(MIN_VIEW_PAGE_SIZE);
			text.inputEl.max = String(MAX_VIEW_PAGE_SIZE);
			text.inputEl.step = '1';
			text.setValue(String(normalizeViewPageSize(settings.viewPageSize)));
			const commit = async (): Promise<void> => {
				const next = normalizeViewPageSize(text.getValue());
				text.setValue(String(next));
				if (next === settings.viewPageSize) return;
				settings.viewPageSize = next;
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
