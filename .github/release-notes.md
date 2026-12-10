## Install

Store listings are the easiest way to install and update. The files below are for trying a build without a store.

| File | How to use it |
| --- | --- |
| `sakuga-type-<version>.vsix` | VS Code: *Extensions* view → `…` menu → *Install from VSIX…* |
| `sakuga-type-chrome-<version>.zip` | Chrome: unzip, open `chrome://extensions`, turn on *Developer mode*, *Load unpacked* and pick the unzipped folder |
| `sakuga-type-firefox-<version>.zip` | Firefox: unzip, open `about:debugging#/runtime/this-firefox`, *Load Temporary Add-on…* and pick `manifest.json` (removed when Firefox closes) |
| `sakuga-type-source-<version>.zip` | Source code of this build, for store reviewers |
| `SHA256SUMS.txt` | Checksums: `sha256sum -c SHA256SUMS.txt` |

Chrome and Firefox cannot install these zips with one click outside their stores. That is a browser rule, not a limitation of the extension.

## What changed
