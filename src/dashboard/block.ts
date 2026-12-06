/**
 * Native dashboard block. `Dashboard.md` holds one ```lifeline-dashboard```
 * fence; this child renders the model into it and repaints on the shared view
 * change signal (sync end, settings save, purge/restore/clear).
 *
 * Table/Cards choices are per open block and survive a repaint. The optional
 * dashboard tab (`view.ts`) uses the same model and renderer.
 */
import { Events, MarkdownRenderChild } from 'obsidian';
import type LifelinePlugin from '../main';
import { openSupportModal } from '../support/updateModal';
import { VIEWS_CHANGED } from '../views/events';
import { buildDashboardForPlugin } from './build';
import {
	renderDashboard,
	type DashboardPanel,
	type PanelMode,
} from './render';

export class DashboardBlock extends MarkdownRenderChild {
	private readonly modes = new Map<DashboardPanel, PanelMode>();

	constructor(
		private readonly plugin: LifelinePlugin,
		containerEl: HTMLElement,
	) {
		super(containerEl);
	}

	onload(): void {
		this.containerEl.addClass('lifeline-dash');
		this.registerEvent(
			(this.plugin.app.workspace as Events).on(VIEWS_CHANGED, () => {
				this.render();
			}),
		);
		this.render();
	}

	private render(): void {
		this.containerEl.empty();
		try {
			const model = buildDashboardForPlugin(this.plugin);
			renderDashboard(this.containerEl, model, {
				app: this.plugin.app,
				getMode: (panel) => this.modes.get(panel) ?? 'cards',
				setMode: (panel, mode) => {
					this.modes.set(panel, mode);
				},
				onSupport: () => openSupportModal(this.plugin),
			});
		} catch (err) {
			console.error('Lifeline: could not render the dashboard', err);
			this.containerEl.createDiv({
				cls: 'lifeline-empty',
				text: 'Could not render the dashboard. Check the developer console for details.',
			});
		}
	}
}
