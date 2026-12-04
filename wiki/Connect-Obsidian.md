# Connect Obsidian

Lifeline stores the Google OAuth client ID, client secret, and refresh token through Obsidian's secret storage. They are kept in your operating system's credential store and are never written to a file in your vault.

## 1. Store the credentials

1. Open **Settings → Lifeline**. The **Google account** group shows **Not connected** until you authenticate.
2. Select the chevron row **Google credentials**.
3. Next to **Google client ID**, select **Create a new secret**. Obsidian's dialog asks for two different things:
   - **Secret ID**: a local nickname for the keychain entry, using lowercase letters, digits, and dashes. Use `lifeline-client-id`, the name Lifeline uses by default.
   - **Secret value**: paste Google's **Client ID** here, the value that ends in `.apps.googleusercontent.com`. Do not put it in **Secret ID**: the dots are rejected as invalid characters.
4. Next to **Google client secret**, repeat with `lifeline-client-secret` as the **Secret ID** and Google's **Client secret** in **Secret value**.

`data.json` stores only the secret names and your preferences. The values stay in the OS keychain.

## 2. Authenticate

1. Go back to **Settings → Lifeline**.
2. Select **Authenticate with Google** and approve read-only YouTube access.
3. The row then reads **Connected**, and the button becomes **Re-authenticate**.

If you change or publish your Google Cloud app later, select **Re-authenticate** so a fresh refresh token is issued.

## 3. Choose the folders

Under **Notes**:

- **Output folder** is required. Sync asks you to set it if blank. Folder fields suggest matches as you type, or you can select the folder icon to browse. A path that does not exist yet is fine, because the sync creates it.
- **Journal folder** is required. Dated bullets link to the daily notes in this folder when the matching note exists. A blank journal folder stops sync until you choose one.

## 4. Choose playlists

Under **Playlists**:

- Optionally set **Watch later playlist**. Lifeline writes it to `Watch Later.md`.
- Open **Backed-up playlists** to see the playlists you created and the ones you saved from other channels in separate groups. Toggle any you do not want backed up. Everything is backed up by default on the first sync. The refresh icon reloads the list.
- For playlists the API misses, expand **Add missing saved playlists**. See [Playlists](Playlists).

## 5. Optional dashboard

Under **Notes → Dashboard**, choose **Dashboard location**:

- **Off** for no dashboard.
- **Note** for `Dashboard.md`.
- **Tab** for a workspace tab.

See [Dashboard](Dashboard).

## 6. Run the first sync

Select **Sync now** under **Sync**, use the ribbon icon, or run the command **Lifeline: Sync now**.

The first run creates your output folder, writes the notes, and records the run in `sync-log.json` in the plugin folder.
