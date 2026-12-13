# Changelog

One file per release, named after the release tag and the version in
`manifest.json` (`0.6.0.md`, never `v0.6.0`).

The release workflow uses the file as the plugin draft body and prepends it to
the `runner-<version>` draft. A missing, empty, or still-template file stops
the release before any draft exists.

`npm version <version>` copies `TEMPLATE.md` to `<version>.md` and stages it
with the manifest and `versions.json` bump. Fill it in and commit it before
tagging.
