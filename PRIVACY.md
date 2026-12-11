# Privacy Policy: Sakuga Type

_Last updated: 2026-12-08_

Sakuga Type is a browser and VS Code extension that plays small animations while you type.

## What it does with your data

**Nothing leaves your device.** Sakuga Type does not collect, transmit, sell, or share any personal data, browsing history, or anything you type. It makes no network requests and has no analytics, telemetry, accounts, or ads.

To place an animation next to your cursor, the extension measures where the caret is in the text field you are typing in. This briefly reads the field's text **inside your browser, in memory**, only to compute a position. The text is not stored, logged, or sent anywhere. Password fields are ignored.

## What it stores

The browser extension saves your own settings in the browser's local extension storage (`storage.local`):
- whether effects are on or off,
- the websites on which you turned them off,
- your style choices (strength, look, words and how often they show up), and
- your sound choices (on or off, key ticks, volume).

These stay on your device and are removed when you uninstall the extension. The VS Code extension uses VS Code's own settings (`sakugaType.*`).

## Permissions, and why

- **Access to all websites** (content script on `<all_urls>`, including frames): needed to show effects in any text field on any page. No page data is read for any other purpose.
- **storage**: to save the settings above.
- **activeTab**: so the toolbar popup can show which site you are on and let you turn effects off for that site.

## Third parties

None. The animation code and lettering are adapted from the open-source project [sakuga-vfx](https://github.com/finktheartist/sakuga-vfx) (MIT) and are bundled into the extension, not loaded from the internet.

## Contact and changes

Questions or concerns: open an issue at https://github.com/luckyabdillah/sakuga-type/issues. If this policy changes, the date above will change and the new version will be published in this repository.
