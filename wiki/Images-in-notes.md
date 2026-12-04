# Images in notes

Two opt-in image settings live under **Images**:

- **Channel avatars and banners** adds `avatar_url` and `banner_url` to each channel bullet, and `avatar` and `banner` once a file is downloaded.
- **Video thumbnails** adds `thumbnail_url` to each playlist and Watch Later bullet, and `thumbnail` once a file is downloaded.

Image fields are inline data in the bullet, not `![[...]]` embeds. The views draw the picture from them. They are written whether or not **Views in notes** is on. Both settings default to **Off**.

The channel image fields can each be dropped with the **Avatar** and **Banner** checkboxes under **Channels.md fields**.

## Channels without a row in Channels.md

A channel you are not subscribed to has no row in Channels.md, so a video bullet carries that channel's `avatar_url` itself, and the view draws it from there.

Those channels are never downloaded, even in Download mode: the field stays `avatar_url` only, and any file an earlier version saved for one is removed on the next sync. This is the usual case on `Liked Videos.md` and `Liked Music.md`.

## Modes

Each setting has three modes:

### Off (default)

No image fields. The notes are byte-for-byte what Lifeline wrote before this option existed.

### Link

The bullet carries the remote URL, for example:

```markdown
[thumbnail_url:: https://i.ytimg.com/vi/abc123/mqdefault.jpg]
```

The view loads it from Google's image hosts (`yt3.ggpht.com` for avatars and banners, `i.ytimg.com` for thumbnails) every time the view renders. That is one request per render, and it tells those hosts which note you opened.

### Download

Lifeline fetches each image once, during sync, checks the bytes are really an image (JPEG, PNG, GIF, or WebP), and saves it. The bullet then also carries a local wikilink, for example:

```markdown
[avatar:: [[Blender Guru_UCxyz_avatar.jpg]]]
[banner:: [[Blender Guru_UCxyz_banner.jpg]]]
[thumbnail:: [[Some Channel_abc123_Video Title_abc123.jpg]]]
```

The view prefers the local file, so nothing is requested when you open a note. Images already on disk are never fetched again. Banners are large, often 100 to 300 KB each.

A removed or unavailable video's downloaded thumbnail is deleted on the next sync, and its bullet keeps only `thumbnail_url`. A Short works the same way while **Identify Shorts** is on: it is never downloaded, and an existing file is removed.

A video or channel renamed upstream leaves its old file under the old title. That copy is swept on the next sync, along with any file for a purged entry.

## Where Download saves files

- Channel avatars go to `<Images folder>/avatars/`.
- Channel banners go to `<Images folder>/banners/`.
- Video thumbnails go to `<Images folder>/thumbnails/<playlist name>/`.

**Images folder** appears when either image setting is set to Download. Leave it empty to keep the files under your output folder. The folder must be inside the vault.

## Download failures

A first sync with Download fetches images a few at a time, before it writes the notes. If the connection drops partway, Lifeline stops downloading, logs one warning, and still writes the notes.

A failed image keeps its remote `*_url` field as a fallback. It drops to no picture only when there is no URL either, so one bad image affects one bullet.

## Blurring

**Video thumbnails** can be blurred per video. Under **Images → Blurred thumbnails**, paste video links or IDs separated by spaces, commas, or new lines. Each blurred thumbnail is revealed with a click. The dashboard never reveals them.

Age-restricted videos blur by default. **Blur age-restricted videos** turns that off while keeping their `[sensitive:: true]` field, so then only the videos in the list blur.

## Quota

Image downloads cost no API quota. Thumbnail URLs are built from the video ID. The avatar and banner URLs come from the channel statistics call described under [Syncing and quota](Syncing-and-quota).

## Privacy

With Link, opening a note loads each image from Google's image hosts, which reveals the note you opened and your IP address. With Download, the same images are fetched once during sync. After that, opening a note requests nothing, and the views never fetch anything themselves. See [Security and privacy](Security-and-privacy).

## Related pages

- [Settings](Settings)
- [What gets written](What-gets-written)
- [Views in notes](Views-in-notes)
- [Syncing and quota](Syncing-and-quota)
