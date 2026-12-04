# Google Cloud setup

Lifeline uses the YouTube Data API v3 with your own OAuth credentials, so your quota and your data stay under your control. Google calls this area the **Google Auth Platform**. Older guides call it the **OAuth consent screen** and **Credentials** pages. It is the same setup under renamed menus.

## 1. Create a project

Go to the [Google Cloud Console](https://console.cloud.google.com/) and create a new project. Any name works, for example "Lifeline".

## 2. Enable the API

Open the [YouTube Data API v3 library page](https://console.cloud.google.com/apis/library/youtube.googleapis.com) and select **Enable**.

## 3. Configure the app

Open the [Google Auth Platform](https://console.cloud.google.com/auth/overview) under **APIs & Services → Google Auth Platform**.

- Under **Branding**, fill in the app name, a support email, and a developer contact email.
- Add `github.com` under **Authorized domains**.
- Set **Application home page** and **Application privacy policy link** to `https://github.com/Aaqil101/obsidian-lifeline`. The repository describes Lifeline, and its **Security & privacy** section is the policy. Google requires the policy to be hosted on the same domain as the home page. Leave **Application Terms of Service link** blank.
- Under **Audience**, add yourself under **Test users**. The user type is **External**.

**Important:** while the app is in *Testing* mode, Google expires refresh tokens after 7 days. Blank Branding links keep **Publish app** disabled, so the app cannot leave *Testing* until the fields above are saved. Then select **Publish app** under **Audience** and confirm.

The confirmation mentions verification because Lifeline requests a sensitive YouTube scope. Verification is not required for personal use, and the unverified-app warning appears once during authorization. If you authenticated before publishing, select **Re-authenticate** afterward so the refresh token is issued in production.

## 4. Create the OAuth client

Open the [Clients page](https://console.developers.google.com/auth/clients) and select **Create client** (or **Create OAuth client** on the OAuth overview).

- Application type: **Desktop app**, not **Web application**.
- Select **Create**, then copy the **Client ID** and **Client secret** from the popup right away.
- **The client secret is shown only once.** Google stores it hashed, so later you only see its last 4 characters. If you lose it, open your client on the **Clients** page and select **Add secret** to create a replacement.

## If authorization fails

If authorization later fails with a `deleted_client` error, Google has deleted your client after six months of inactivity ([details](https://support.google.com/cloud/answer/6158849#unused-client-deletion)). Create a new client and update the stored secret. See [Troubleshooting](Troubleshooting).

Next: [Connect Obsidian](Connect-Obsidian).
