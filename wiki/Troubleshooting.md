## Google Authentication

### `deleted_client`

Google deleted the OAuth client after six months of inactivity. Create a new **Desktop app** client under [Google Cloud setup](Google-Cloud-setup), store the new client ID and secret in **Google credentials**, then select **Reauthenticate**.

### The Secret Dialog Rejects the Client ID

Obsidian's secret dialog has two fields:

- **Secret ID** is a local nickname. Use lowercase letters, digits, and dashes, for example `lifeline-client-id`.
- **Secret value** is Google's client ID, the value ending in `.apps.googleusercontent.com`.

Dots in **Secret ID** are invalid. Put the client ID in **Secret value**, not in **Secret ID**.

### Authentication Succeeds but Sync Fails Later

The refresh token may have expired. While the Google Cloud app is in *Testing* mode, Google expires refresh tokens after 7 days. Publish the app under **Audience**, then select **Reauthenticate**.

### The Unverified App Warning Appears

That is expected for a personal OAuth app that requests a sensitive YouTube scope. Verification is not required for personal use. Continue through the warning once.

### Wrong Google Account

Remove Lifeline at [myaccount.google.com/permissions](https://myaccount.google.com/permissions), then authenticate again with the account you want to back up.

## Sync

### Sync Asks for an Output Folder

Set **Settings → Lifeline → Notes → Output folder**. The folder is required. A path that does not exist yet is fine, because sync creates it.

### Sync Stops and Asks for a Journal Folder

Set **Settings → Lifeline → Notes → Journal folder**. A blank journal folder pauses sync until you choose one.

### Sync Pauses Because `state/playlists.json` Is Missing

If `state/runtime.json` exists but `state/playlists.json` is gone, Lifeline pauses instead of replacing the backup with an empty one.

- Restore `state/playlists.json` from a backup, or
- Delete `state/runtime.json` and reload Obsidian to start a new backup.

### A State File Is Corrupt

Lifeline copies the bad file to `<name>.corrupt-<timestamp>` before continuing with defaults. Restore the original from your own backup if you need the old data.

### A Run Reports a Quota Warning

**Quota soft limit** is a warning threshold, not a hard stop. The run completes. Wait for the quota to reset at midnight Pacific time, or lower your sync frequency.

### One Resource Fails but Others Sync

That is expected. Errors are isolated per resource and recorded in the sync log. Open the status bar or run **Open sync log** to see which part failed.

### Liked Videos or Liked Music Does Not Sync

Those lists use undocumented system playlist IDs. Google can refuse them without notice. The refusal costs only that list for that run; the other lists still sync and the existing note stays on disk. Try again later, or leave the toggle off.

### A Deleted or Private Video Is Missing from the Note

Unavailable videos do not get a bullet. They stay in `state/playlists.json` and are counted in `unavailable_count`. A removed video can still appear while the playlist is in **Keep** mode. See [Playlists](Playlists).

## Views and Dashboard

### A Note Still Shows Plain Bullets

Turn on **Views in notes** under **Notes → Views in notes**, then sync. With the views on, the bullets live in the companion `Name.data.md` note. Select **Refresh entries** in the view toolbar if you edited the note by hand.

### The Dashboard Is a Short Pointer Note

The dashboard is in **Tab** mode. Open it from the dashboard ribbon icon or **Lifeline: Open dashboard**. Choose **Note** under **Dashboard location** if you want `Dashboard.md` to be the live note again.

### The Dashboard Does Not Refresh

Section, limit, hero, and crop changes apply immediately. After a sync, the open note or tab repaints itself. In Note mode, run **Refresh dashboard note** or select the refresh icon on the Dashboard subpage.

### Images Do Not Draw

Check the image mode under **Images**. **Off** writes no fields. **Link** needs a working connection to Google's image hosts. **Download** fetches during sync, so run a sync after switching.

A failed image keeps its remote URL and falls back to it. If there is no URL either, that one bullet has no picture.

## Installation

### The Plugin Does Not Load

Confirm `main.js`, `manifest.json`, and `styles.css` are at the top level of `<YourVault>/.obsidian/plugins/lifeline/`, then reload Obsidian.

### Commands or Settings Are Missing

Enable Lifeline under **Settings → Community plugins**, and update Obsidian to 1.14.0 or newer.

### Sync Never Starts on Mobile

Lifeline is desktop-only. The OAuth flow uses a loopback redirect on `127.0.0.1`, which mobile Obsidian does not support.

## Related Pages

- [Installation](Installation)
- [Google Cloud setup](Google-Cloud-setup)
- [Connect Obsidian](Connect-Obsidian)
- [Syncing and quota](Syncing-and-quota)
- [Upgrading](Upgrading)
