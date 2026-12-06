/**
 * Optional workspace view for the dashboard. It renders the same model as the
 * `Dashboard.md` block and repaints on the same `lifeline:views-changed` signal,
 * so the note and the tab stay in step without a second implementation.
 */
import { Events, ItemView, type App, type WorkspaceLeaf } from 'obsidian';
import type LifelinePlugin from '../main';
import { openSupportModal } from '../support/updateModal';
import { VIEWS_CHANGED } from '../views/events';
import { buildDashboardForPlugin } from './build';
import { DASHBOARD_VIEW_TYPE } from './constants';
import { dashboardIncludesTab } from './mode';
import { openDashboard } from './open';
import {
	renderDashboard,
	type DashboardPanel,
	type PanelMode,
} from './render';

export class DashboardView extends ItemView {
	private readonly modes = new Map<DashboardPanel, PanelMode>();

	constructor(
		leaf: WorkspaceLeaf,
		private readonly plugin: LifelinePlugin,
	) {
		super(leaf);
	}

	getViewType(): string {
		return DASHBOARD_VIEW_TYPE;
	}

	getDisplayText(): string {
		return 'Lifeline dashboard';
	}

	getIcon(): string {
		return 'layout-dashboard';
	}

	async onOpen(): Promise<void> {
		this.contentEl.addClass('lifeline-dashboard-view');
		this.registerEvent(
			(this.app.workspace as Events).on(VIEWS_CHANGED, () => {
				this.render();
			}),
		);
		this.render();
	}

	async onClose(): Promise<void> {
		this.contentEl.empty();
	}

	private render(): void {
		const scrollTop = this.contentEl.scrollTop;
		this.contentEl.empty();
		const root = this.contentEl.createDiv({ cls: 'lifeline-dash' });
		try {
			const model = buildDashboardForPlugin(this.plugin);
			renderDashboard(root, model, {
				app: this.app,
				getMode: (panel) => this.modes.get(panel) ?? 'cards',
				setMode: (panel, mode) => {
					this.modes.set(panel, mode);
				},
				onSupport: () => openSupportModal(this.plugin),
			});
		} catch (err) {
			console.error('Lifeline: could not render the dashboard tab', err);
			root.createDiv({
				cls: 'lifeline-empty',
				text: 'Could not render the dashboard. Check the developer console for details.',
			});
		}
		this.contentEl.scrollTop = scrollTop;
	}
}

/** The ribbon element, so a mode change can hide or reveal it. */
let ribbonEl: HTMLElement | null = null;

/** Show the dashboard ribbon only while the Dashboard mode includes the tab. */
export function setDashboardRibbonVisible(visible: boolean): void {
	ribbonEl?.toggleClass('lifeline-dashboard-ribbon-hidden', !visible);
}

/** Close every open dashboard tab, used when the mode stops including the tab. */
export function closeDashboardViews(app: App): void {
	for (const leaf of app.workspace.getLeavesOfType(DASHBOARD_VIEW_TYPE)) {
		leaf.detach();
	}
}

/** Register the view, its ribbon icon, and the open command. */
export function registerDashboardView(plugin: LifelinePlugin): void {
	plugin.registerView(
		DASHBOARD_VIEW_TYPE,
		(leaf) => new DashboardView(leaf, plugin),
	);
	ribbonEl = plugin.addRibbonIcon('layout-dashboard', 'Open lifeline dashboard', () => {
		void openDashboard(plugin);
	});
	setDashboardRibbonVisible(dashboardIncludesTab(plugin.settings.dashboardMode));
	plugin.addCommand({
		id: 'open-dashboard',
		name: 'Open dashboard',
		checkCallback: (checking) => {
			if (!dashboardIncludesTab(plugin.settings.dashboardMode)) return false;
			if (!checking) void openDashboard(plugin);
			return true;
		},
	});
	// A restored workspace can bring back a dashboard tab that the current
	// mode no longer offers. Close it once the layout is ready.
	plugin.app.workspace.onLayoutReady(() => {
		setDashboardRibbonVisible(dashboardIncludesTab(plugin.settings.dashboardMode));
		if (!dashboardIncludesTab(plugin.settings.dashboardMode)) {
			closeDashboardViews(plugin.app);
		}
	});
}
