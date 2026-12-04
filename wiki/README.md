# Lifeline wiki source

These Markdown files are the source for the [Lifeline GitHub wiki](https://github.com/Aaqil101/obsidian-lifeline/wiki).

- `Home.md` is the wiki landing page.
- `_Sidebar.md` and `_Footer.md` are GitHub wiki layout files.
- Every other page is copied to the wiki repository as its own page.
- This `README.md` is for the repository only. Do not copy it to the wiki.

## Publishing

A push to `master` that changes `wiki/**` publishes this folder automatically through `.github/workflows/wiki.yml`. The workflow mirrors every file except this `README.md` into `Aaqil101/obsidian-lifeline.wiki.git` and commits only when something changed.

To publish manually:

1. Clone `git@github.com:Aaqil101/obsidian-lifeline.wiki.git`.
2. Copy every file in this folder except this `README.md` to the clone root.
3. Commit and push.

GitHub creates the `.wiki.git` repository only after the first wiki page exists. If the clone fails, save a first page on github.com first.

This folder is the source of truth. Wiki edits made in the GitHub UI are not synced back, and the next publish overwrites them or removes pages that exist only in the wiki. Pull UI edits into a local wiki clone and copy them here if you want to keep them.

The plugin's development guide also describes this flow on the [Development](https://github.com/Aaqil101/obsidian-lifeline/wiki/Development) wiki page.
