# Security and privacy

This page mirrors Lifeline's security and privacy policy. The canonical version lives in the **Security and privacy** section of the [repository README](https://github.com/Aaqil101/obsidian-lifeline#security--privacy), which is the URL used for Google OAuth branding.

## Secrets stay in your system keychain

The OAuth client ID, client secret, and refresh token are stored through Obsidian's `SecretStorage` (Obsidian 1.11.4 or newer). That uses the OS credential store, such as Windows Credential Manager or macOS Keychain.

They are **never** written to `data.json`, the `state/` folder, or any file in your vault. Those files hold only secret names, preferences, and sync state.

## What leaves your machine

- OAuth calls to `accounts.google.com` and `oauth2.googleapis.com`.
- YouTube Data API calls to `www.googleapis.com/youtube/v3`, with the `youtube.readonly` scope.
- Image requests to `yt3.ggpht.com` and `i.ytimg.com`, but only when an image setting is on Link or Download.

## Images are opt-in

Both image settings default to Off.

- With **Link**, a note view loads each image from Google's image hosts, which reveals the note you opened and your IP address.
- With **Download**, the same images are fetched once during sync. After that, opening a note requests nothing, and the views never fetch anything themselves.

## Vault contents stay local

Lifeline never sends your vault contents, note titles, or file names to Google. It only requests the data and images named above.

## No telemetry

Lifeline has no telemetry, no third-party services, and no remote code. Every view is rendered locally by the plugin.

## Revoking access

Remove Lifeline at [myaccount.google.com/permissions](https://myaccount.google.com/permissions), and delete the stored secrets from Obsidian's secret storage if you want.

The keychain is per machine, so on a new machine you authenticate again.

## Related pages

- [Google Cloud setup](Google-Cloud-setup)
- [Connect Obsidian](Connect-Obsidian)
- [Images in notes](Images-in-notes)
