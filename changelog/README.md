# Changelog

Two files per release, both complete release bodies:

- `<version>.md` for the plugin release.
- `runner-<version>.md` for the optional `runner-<version>` release.

Names match the tag exactly, with no `v` prefix. The release workflow uses each
file as its draft body and fails when either file is missing, empty, or still
contains the template marker.

`npm version <version>` copies `TEMPLATE.md` and `TEMPLATE-runner.md` to those
two files (replacing `{{version}}` in the runner one) and stages them with the
manifest and `versions.json` bump. Fill both in and commit them before tagging.
