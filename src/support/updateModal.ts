/**
 * One support modal, opened from three places: the prompt after an update, the
 * Support command, and the dashboard heart button. It is a static dialog:
 * nothing is fetched, and a link opens only when the user selects a button.
 */
import { Modal, Setting, setIcon, type App, type ButtonComponent } from 'obsidian';
import { RELEASES_URL, SPONSOR_URL } from '../constants';
import type LifelinePlugin from '../main';

export interface SupportModalOptions {
	/** Defaults to Support Lifeline; the update flow passes Lifeline updated. */
	title?: string;
	/** Running version, shown only by the update flow. */
	version?: string;
}

/** Open the support dialog for a plugin instance. */
export function openSupportModal(plugin: LifelinePlugin, options: SupportModalOptions = {}): void {
	new SupportModal(plugin.app, options).open();
}

/**
 * A Sponsor button with a heart glyph before its label. The label is built by
 * hand because a ButtonComponent that gets both text and an icon can drop one
 * of them, and Obsidian offers no order control.
 */
export function labelSponsorButton(button: ButtonComponent): void {
	button.buttonEl.empty();
	button.buttonEl.addClass('lifeline-support-sponsor');
	setIcon(button.buttonEl, 'heart');
	button.buttonEl.createSpan({ text: 'Sponsor' });
	button.buttonEl.setAttribute('aria-label', 'Sponsor');
}

class SupportModal extends Modal {
	constructor(
		app: App,
		private readonly options: SupportModalOptions = {},
	) {
		super(app);
	}

	onOpen(): void {
		this.titleEl.setText(this.options.title ?? 'Support Lifeline');
		const { contentEl } = this;
		if (this.options.version) {
			contentEl.createEl('p', {
				cls: 'lifeline-support-version',
				text: `You are running Lifeline ${this.options.version}.`,
			});
		}
		contentEl.createEl('p', {
			text: 'Lifeline stays free and open source. Sponsorship is optional and helps cover maintenance, fixes, and new features.',
		});
		const actions = new Setting(contentEl).setClass('lifeline-support-actions');
		actions.addButton((button) => {
			labelSponsorButton(button);
			button.setCta().onClick(() => {
				window.open(SPONSOR_URL, '_blank');
				this.close();
			});
		});
		actions.addButton((button) =>
			button.setButtonText('Release notes').onClick(() => {
				window.open(RELEASES_URL, '_blank');
				this.close();
			}),
		);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
