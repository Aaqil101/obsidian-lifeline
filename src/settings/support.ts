/**
 * Support: sponsor, issues, and releases, plus the running version. The rows
 * are static links, so opening settings fetches nothing; the browser opens only
 * when the user selects a button.
 *
 * The page is deliberately separate from the other five groups: it is not a
 * configuration choice, and the landing tab should not spend a full row on it.
 */
import { Setting, type SettingDefinitionGroup } from 'obsidian';
import { ISSUES_URL, RELEASES_URL, SPONSOR_URL } from '../constants';
import { labelSponsorButton } from '../support/updateModal';
import { group, noteParagraph, pageDefinition, pageIntro, type SettingsHost } from './ui';

/** Landing group: the door to the support page. */
export function supportGroup(host: SettingsHost): SettingDefinitionGroup {
	return {
		type: 'group',
		heading: 'Support',
		cls: 'lifeline-settings-group',
		items: [
			pageDefinition(
				host,
				'Support Lifeline',
				'Sponsor development, report a problem, or read the release notes.',
				renderSupportPage,
			),
		],
	};
}

/** Support sub-page: sponsor, issues, releases, and the running version. */
export function renderSupportPage(host: SettingsHost, containerEl: HTMLElement): void {
	const { plugin } = host;
	pageIntro(
		containerEl,
		'Lifeline stays free and open source. Support is optional and never unlocks anything.',
	);

	const card = group(containerEl, 'Support Lifeline');
	new Setting(card)
		.setName('Sponsor on GitHub')
		.setDesc('Help cover the time spent on maintenance, fixes, and new features.')
		.addButton((button) => {
			labelSponsorButton(button);
			button.setCta().onClick(() => {
				window.open(SPONSOR_URL, '_blank');
			});
		});
	new Setting(card)
		.setName('Report a problem')
		.setDesc('Open the issue tracker for bugs and feature requests.')
		.addButton((button) =>
			button.setButtonText('Open issues').onClick(() => {
				window.open(ISSUES_URL, '_blank');
			}),
		);
	new Setting(card)
		.setName('Release notes')
		.setDesc('See what changed in each release.')
		.addButton((button) =>
			button.setButtonText('Open releases').onClick(() => {
				window.open(RELEASES_URL, '_blank');
			}),
		);

	noteParagraph(
		group(containerEl),
		`Lifeline ${plugin.manifest.version} by ${plugin.manifest.author}.`,
	);
}
