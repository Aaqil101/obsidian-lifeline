# Installation

Lifeline is a **desktop-only** Obsidian plugin. It requires Obsidian **1.14.0 or newer** and a desktop operating system, because the Google OAuth flow uses a loopback redirect on `127.0.0.1`.

## Option A: Community plugins browser (recommended)

1. Open **Settings → Community plugins** and make sure restricted mode is off.
2. Select **Browse**, search for **Lifeline**, and install it.
3. Enable **Lifeline**.

Lifeline is listed in the Obsidian community catalog: [community.obsidian.md/plugins/lifeline](https://community.obsidian.md/plugins/lifeline).

## Option B: BRAT

Use this to test a beta build before it reaches the community catalog.

1. Install [BRAT](https://github.com/TfTHacker/obsidian-brat) from the community plugins browser.
2. Open **Settings → BRAT → Add beta plugin** and enter `Aaqil101/obsidian-lifeline`.
3. Enable **Lifeline** under **Settings → Community plugins**.

## Option C: Manual

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/Aaqil101/obsidian-lifeline/releases/latest).
2. Copy them into `<YourVault>/.obsidian/plugins/lifeline/`.
3. Reload Obsidian and enable **Lifeline** under **Settings → Community plugins**.

## After install

1. Create your own Google OAuth client. Follow [Google Cloud setup](Google-Cloud-setup).
2. Store the client ID and client secret in Obsidian, then authenticate. Follow [Connect Obsidian](Connect-Obsidian).
3. Set the required **Output folder** and **Journal folder** under **Settings → Lifeline → Notes**.
4. Optionally choose a watch-later playlist and the playlists to back up.
5. Select **Sync now**.

The first sync creates the output folder if it does not exist. Everything is backed up by default on the first sync, and you can turn individual playlists off later.

## Troubleshooting installation

- **The plugin does not load:** confirm `main.js` and `manifest.json` are at the top level of `<YourVault>/.obsidian/plugins/lifeline/`, then reload Obsidian.
- **The command is missing:** enable the plugin under **Settings → Community plugins**.
- **The settings tab is empty or old:** update Obsidian to 1.14.0 or newer.
- **The OAuth window never returns:** the loopback redirect needs a desktop system. Mobile is not supported.

More fixes are on [Troubleshooting](Troubleshooting).
