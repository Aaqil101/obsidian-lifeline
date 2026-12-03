/**
 * Dashboard tab helpers: open or reveal the workspace view, and resolve note
 * links without replacing the dashboard tab with the target note.
 *
 * Both the note block and the view use `revealOrOpen`, so a playlist or channel
 * link keeps the dashboard open and reveals an existing note tab or opens a new
 * one. Questline uses the same pattern for its in-note blocks.
 */
import { MarkdownView, type App, type WorkspaceLeaf } from 'obsidian';
import type LifelinePlugin from '../main';
import { DASHBOARD_VIEW_TYPE } from './constants';

/** An already open Markdown tab for `path`, or null. */
function findMarkdownLeaf(app: App, path: string): WorkspaceLeaf | null {
	for (const leaf of app.workspace.getLeavesOfType('markdown')) {
		const view = leaf.view;
		if (view instanceof MarkdownView && view.file?.path === path) return leaf;
		const state = leaf.getViewState();
		if (state.type === 'markdown' && state.state?.file === path) return leaf;
	}
	return null;
}

/** Reveal an open note, or open the note in a new tab. */
export function revealOrOpen(app: App, path: string): void {
	const leaf = findMarkdownLeaf(app, path);
	if (leaf) {
		void app.workspace.revealLeaf(leaf);
		return;
	}
	void app.workspace.openLinkText(path, '', 'tab');
}

/** Focus the open dashboard tab, or open it in a new main-workspace tab. */
export async function openDashboard(plugin: LifelinePlugin): Promise<void> {
	const { workspace } = plugin.app;
	const [existing] = workspace.getLeavesOfType(DASHBOARD_VIEW_TYPE);
	if (existing) {
		await workspace.revealLeaf(existing);
		return;
	}
	const leaf = workspace.getLeaf('tab');
	await leaf.setViewState({ type: DASHBOARD_VIEW_TYPE, active: true });
}
