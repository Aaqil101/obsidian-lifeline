/**
 * Google account: the landing group carries the connection status and a door
 * to the credentials, because the client ID and secret are set once and then
 * never looked at again. Keeping them off the landing page leaves the first
 * screen for things that are checked regularly.
 */
import { Notice, SecretComponent, Setting, type SettingDefinitionGroup } from 'obsidian';
import { SECURITY_URL } from '../constants';
import { DEFAULT_SETTINGS } from './types';
import { authErrorMessage, group, pageDefinition, pageIntro, renderRow, type SettingsHost } from './ui';

/** Landing group: are we connected, and how to change that. */
export function accountGroup(host: SettingsHost): SettingDefinitionGroup {
	const { plugin } = host;
	const connected = plugin.auth.isConnected();

	const status = renderRow(
		connected ? 'Connected' : 'Not connected',
		connected
			? 'Lifeline can read your subscriptions. The refresh token lives in the system keychain.'
			: 'Authenticate to let Lifeline read your subscriptions.',
		(setting) => {
			setting.setClass('lifeline-connection');
			setting.setClass(connected ? 'lifeline-connection--ok' : 'lifeline-connection--off');
			setting.addButton((button) =>
				button
					.setButtonText(connected ? 'Re-authenticate' : 'Authenticate with Google')
					.setCta()
					.onClick(async () => {
						button.setDisabled(true);
						button.setButtonText('Waiting for browser…');
						try {
							await plugin.auth.authenticate();
							new Notice('Lifeline is connected to YouTube.');
						} catch (err) {
							new Notice(authErrorMessage(err), 20000);
						} finally {
							button.setDisabled(false);
							host.refresh();
						}
					}),
			);
		},
	);

	return {
		type: 'group',
		heading: 'Google account',
		cls: 'lifeline-settings-group',
		items: [
			status,
			pageDefinition(
				host,
				'Google credentials',
				'Client ID and client secret, stored in the system keychain rather than in data.json.',
				renderCredentialsPage,
			),
		],
	};
}

/** Credentials sub-page: the two keychain secrets plus the security notes. */
export function renderCredentialsPage(host: SettingsHost, containerEl: HTMLElement): void {
	const { settings } = host.plugin;
	pageIntro(
		containerEl,
		'Secrets live in the system keychain; only their names are stored in data.json.',
	);
	const card = group(containerEl, 'Google credentials');

	new Setting(card)
		.setName('Google client ID')
		.setDesc(
			`Create a secret named ${DEFAULT_SETTINGS.clientIdName}, then paste Google's client ID into the secret value field. The name is only a local label.`,
		)
		.addComponent((el) =>
			new SecretComponent(host.plugin.app, el)
				.setValue(settings.clientIdName)
				.onChange(async (value) => {
					settings.clientIdName = value ?? '';
					await host.plugin.saveSettings();
				}),
		);

	new Setting(card)
		.setName('Google client secret')
		.setDesc(
			`Create a secret named ${DEFAULT_SETTINGS.clientSecretName}, then paste Google's client secret into the secret value field.`,
		)
		.addComponent((el) =>
			new SecretComponent(host.plugin.app, el)
				.setValue(settings.clientSecretName)
				.onChange(async (value) => {
					settings.clientSecretName = value ?? '';
					await host.plugin.saveSettings();
				}),
		);

	new Setting(card)
		.setName('Security')
		.setDesc('How the plugin stores your credentials, and what data leaves your machine.')
		.addButton((button) =>
			button.setButtonText('Open security notes').onClick(() => {
				window.open(SECURITY_URL, '_blank');
			}),
		);
}
