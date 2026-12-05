/**
 * Shared settings building blocks: the native group card (still used inside
 * imperative sub-pages), the wrapper that opens one of those sub-pages from
 * the declarative tab, and the row helper the landing groups are built from.
 *
 * Everything here is a free function taking a SettingsHost rather than a
 * method on the tab, so the tab can be split across page modules without any
 * of them importing it (they only `import type` the host interface).
 *
 * The landing rows are deliberately `render` definitions rather than native
 * `control` definitions: several of them carry behaviour a plain control
 * cannot express (a folder value that only commits on blur, a toggle the
 * Dataview gate can reject, a dropdown that rewrites generated scripts), so
 * the existing imperative rows are kept and merely hosted. The definition
 * still carries the name and desc, which is what settings search indexes.
 */
import {
	Setting,
	SettingPage,
	type SettingDefinitionPage,
	type SettingDefinitionRender,
} from 'obsidian';
import type LifelinePlugin from '../main';
import { openDropdownMenu } from '../ui/dropdownMenu';

/**
 * What a page module may touch on the tab. Declared here rather than in
 * index.ts so page modules depend on this file only, never on the tab class
 * itself (`plugin` is a type-only import, which esbuild erases).
 *
 * `refresh()` re-renders whichever view the caller is part of: the landing
 * tab, or the sub-page a page function was opened inside. It is the only
 * re-render entry point a page module gets, since the declarative tab has no
 * `display()` of its own to call.
 */
export interface SettingsHost {
	readonly plugin: LifelinePlugin;
	refresh(): void;
}

export const SECURITY_URL = 'https://github.com/Aaqil101/obsidian-lifeline#security--privacy';

/**
 * A settings dropdown that opens the shared joined-card menu instead of a
 * native select. The closed control is a small button; the popup follows the
 * theme and keeps the active row marked. Use it where a native select's OS
 * popup would look out of place.
 */
export function menuDropdown<T extends string>(
	setting: Setting,
	options: ReadonlyArray<{ value: T; label: string }>,
	value: T,
	onChange: (value: T) => void | Promise<void>,
): void {
	let current = value;
	const button = setting.controlEl.createEl('button', { cls: 'lifeline-menu-dropdown' });
	button.type = 'button';
	button.setAttribute('aria-haspopup', 'menu');
	button.setAttribute('aria-expanded', 'false');
	const label = button.createSpan({ cls: 'lifeline-menu-dropdown-label' });
	button.createSpan({ cls: 'lifeline-menu-dropdown-chevron', attr: { 'aria-hidden': 'true' } });
	const paint = (): void => {
		const text = options.find((option) => option.value === current)?.label ?? String(current);
		label.setText(text);
		button.setAttribute('title', text);
		button.setAttribute('aria-label', text);
	};
	paint();
	button.addEventListener('click', () => {
		openDropdownMenu({
			anchor: button,
			options,
			value: current,
			onSelect: (next) => {
				current = next;
				paint();
				void onChange(next);
			},
		});
	});
}

/**
 * Imperative group card: a section heading, an optional note, and a
 * `.setting-items` card.
 *
 * Only sub-pages use this now: the landing groups come from
 * `getSettingDefinitions()`, whose groups carry their own heading. A
 * sub-page is drawn imperatively (its rows depend on live state the
 * definition tree has no way to express), so it keeps this helper.
 *
 * A note under a named group becomes the heading's description; a note
 * without a name is written as an inset paragraph, which is the shape a
 * card with no heading needs.
 */
export function group(
	containerEl: HTMLElement,
	name?: string,
	note?: string,
	decorateHeading?: (heading: Setting) => void,
): HTMLDivElement {
	const card = containerEl.createDiv({ cls: 'setting-group lifeline-settings-card' });
	if (name) {
		const heading = new Setting(card).setName(name).setHeading();
		if (note) heading.setDesc(note);
		decorateHeading?.(heading);
	} else if (note) {
		noteParagraph(card, note);
	}

	return card.createDiv({ cls: 'setting-items' });
}

/** A short page-level introduction below the framework title. */
export function pageIntro(containerEl: HTMLElement, text: string): void {
	const header = containerEl.createDiv({ cls: 'lifeline-settings-header' });
	header.createEl('p', { cls: 'lifeline-settings-intro', text });
}

/** How a sub-page module draws itself: a host plus the container to fill. */
export type PageRenderer = (host: SettingsHost, containerEl: HTMLElement) => void;

/**
 * One landing row as a declarative definition. The name and desc live on the
 * definition, which is what settings search indexes and the framework renders;
 * they are also written onto the row so a row the framework hands over bare
 * still labels itself. The draw callback only adds controls.
 */
export function renderRow(
	name: string,
	desc: string | undefined,
	draw: (setting: Setting) => void,
	visible?: () => boolean,
): SettingDefinitionRender {
	return {
		name,
		desc,
		visible,
		render: (setting) => {
			setting.setName(name);
			if (desc !== undefined) setting.setDesc(desc);
			draw(setting);
		},
	};
}

/**
 * A sub-page hosted by an existing imperative page renderer, opened through
 * the framework's own navigation (so it gets a native back affordance and no
 * longer needs the router's back crumb).
 *
 * The host handed to the page is scoped to this page: `refresh()` re-runs
 * this page's own `display()`, so a row that needs to repaint what it is part
 * of repaints the sub-page, not the whole tab.
 */
class HostedPage extends SettingPage {
	private bound!: { host: SettingsHost; render: PageRenderer };

	bind(host: SettingsHost, render: PageRenderer): void {
		this.bound = {
			host: { plugin: host.plugin, refresh: () => this.display() },
			render,
		};
	}

	display(): void {
		this.containerEl.empty();
		this.containerEl.addClass('lifeline-settings-page');
		this.bound.render(this.bound.host, this.containerEl);
	}
}

/**
 * A navigable entry in the landing tab that opens an imperative sub-page.
 * `desc` is shown on the entry and indexed for settings search.
 */
export function pageDefinition(
	host: SettingsHost,
	name: string,
	desc: string,
	render: PageRenderer,
): SettingDefinitionPage {
	return {
		type: 'page',
		name,
		desc,
		page: () => {
			const page = new HostedPage();
			page.title = name;
			page.bind(host, render);
			return page;
		},
	};
}

/** Muted paragraph inside a card, for prose that is not a setting row. */
export function noteParagraph(card: HTMLElement, text: string): void {
	card.createEl('p', { cls: 'setting-item-description lifeline-settings-note', text });
}

/** Human-readable message for auth/catalog failures shown in notices. */
export function authErrorMessage(err: unknown): string {
	return err instanceof Error ? err.message : String(err);
}
