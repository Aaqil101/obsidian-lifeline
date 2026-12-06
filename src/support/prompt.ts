/**
 * The one-time support prompt after an update.
 *
 * A fresh install records the running version and shows nothing, so nobody is
 * asked for money before using the plugin. A version change records the new
 * version before opening the modal once. The same version does nothing, and no
 * timer or recurring reminder exists.
 */
import type LifelinePlugin from '../main';
import { openSupportModal } from './updateModal';

const UPDATED_TITLE = 'Lifeline updated';

/** Register the check for the first moment the workspace is ready. */
export function registerSupportPrompt(plugin: LifelinePlugin): void {
	let active = true;
	plugin.register(() => {
		active = false;
	});
	plugin.app.workspace.onLayoutReady(() => {
		if (active) void checkUpdatePrompt(plugin);
	});
}

async function checkUpdatePrompt(plugin: LifelinePlugin): Promise<void> {
	const current = plugin.manifest.version;
	const seen = plugin.settings.lastSeenVersion;
	if (!seen) {
		await recordSeenVersion(plugin, current);
		return;
	}
	if (seen === current) return;
	await recordSeenVersion(plugin, current);
	openSupportModal(plugin, { title: UPDATED_TITLE, version: current });
}

async function recordSeenVersion(plugin: LifelinePlugin, version: string): Promise<void> {
	plugin.settings.lastSeenVersion = version;
	try {
		await plugin.saveSettings();
	} catch (err) {
		// Recording the version is bookkeeping, not a reason to withhold the
		// prompt or block startup. The worst case is one repeated prompt.
		console.error('Lifeline: could not record the last seen version', err);
	}
}
