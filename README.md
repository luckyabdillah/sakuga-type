# Sakuga Type

Manga-style typing effects for every text field: dust, sparkles, flying crystal chips, and now and then a Japanese sound-effect word (ポン, ドン, ズザッ, カチッ…) pops up while you type. In the browser, some moments get their own: pasting (バシッ), cutting (シュッ), holding Backspace (キュッ) and sending a message (ドーン), and there is optional sound (off by default), synthesized on the fly with no audio files. Type fast without stopping and it builds a combo: the effects heat up, カタカタ marks the warm-up and ドドド!! the long runs (in VS Code too).

One codebase, three targets:

| Target | Where it works | Status |
|---|---|---|
| Chrome (Manifest V3) | `<input>`, `<textarea>`, `contenteditable`, shadow DOM, iframes, Google Docs and Slides | **published**: [Chrome Web Store](https://chromewebstore.google.com/detail/ojgdlkhmehknldamoemjgmanmdmnjpfh) |
| Firefox | same as Chrome | **published**: [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/sakuga-type/) |
| VS Code | the code editor | **published**: [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=luckyabdillah.sakuga-type) |

Effects are thrown *up and away* from the line you are typing, so what you just wrote stays readable. They are skipped in password fields and when your system asks for reduced motion. Nothing you type is stored or sent anywhere.

## Inspiration and credits

**Sakuga Type exists because of [sakuga-vfx](https://github.com/finktheartist/sakuga-vfx) by Justin Finkelman** ([gallery](https://sakuga-vfx.vercel.app/gallery/)), a set of UI components whose controls kick up manga-style effects. Its `input` component, where every key throws a puff of dust from the caret, made us ask: what if that worked in *every* text field, in the browser and in the editor?

Sakuga Type is an independent project. It is **not affiliated with or endorsed by** sakuga-vfx or its author. Parts of it are adapted from sakuga-vfx under its MIT license: the effect drawing code (puff, shards, ticks, kira, burst, the spring) and the sound-effect lettering. The upstream README states the lettering was generated with GPT Image and traced into paths. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the full notice. If you like the look, go star their repo.

## How it works

- **Browsers.** A content script listens for `input` events on the whole page and draws on one shared, `pointer-events: none` canvas that exists only while an effect is playing. The caret position comes from a mirror element for `<input>`/`<textarea>` (measured one frame after the key, so scrolled textareas are right) and from the `Selection` range for `contenteditable`.
- **Google Docs and Slides.** They draw their own text and send typing to a hidden iframe, so no `input` event ever reaches a normal field. `src/web/google-docs.ts` listens to that iframe and reads the position of the caret the page draws. It relies on Google's internal class names, which are not an official API: if they change, effects there stop until this file is updated.
- **VS Code.** Extensions cannot draw over the editor, but they can attach an image to the caret through the Decorations API (`after.contentIconPath`). So VS Code runs the *same* effect and recipe code as the browser, against a recording stand-in for the canvas (`src/vscode/canvas-svg.ts`) that writes each frame as SVG instead of pixels. One keystroke becomes one animated SVG (30 frames a second, each shown by a CSS animation), cropped to what was drawn and placed where the browser would have drawn it. A bit of CSS passed through `textDecoration` (`position: absolute`) keeps it out of the text flow. This trick is widely used but is not an official API, so it may need adjusting for future VS Code versions. Near the top of the editor, where there is no room above, words drop below the line, as in the browser.

## Project layout

```
src/core/     effect engine for browsers: canvas, spring, effects, lettering paths, "recipes" (what happens on a key)
src/web/      browser extension: content script, caret detection, field detection, settings, popup
src/vscode/   VS Code extension: canvas-to-SVG recorder, decoration spawner, events and settings
public/       popup.html and icons (icons are generated, see below)
scripts/      build scripts (browsers, VS Code), icon generator
site/         landing page (static; its demo runs the same effect code as the extension)
test/         manual test pages
vscode/       the VS Code extension's own package.json, README and build output
assets/       logo
```

## Getting started (local development)

Requirements: Node.js 20+ and npm. The Firefox and VS Code steps need those apps installed.

```bash
git clone https://github.com/luckyabdillah/sakuga-type.git
cd sakuga-type
npm install
npm run build          # browser extension → dist/chrome and dist/firefox
npm run build:vscode   # VS Code extension → vscode/dist
```

Day to day:

| Command | What it does |
|---|---|
| `npm run build` | Build Chrome and Firefox (same sources, different manifest) |
| `npm run watch` | Rebuild the browser extension on change |
| `npm run build:vscode` / `npm run watch:vscode` | Build / watch the VS Code extension |
| `npm test` | Typecheck + build everything (a smoke check, see [Testing](#testing)) |

Releasing (see [Releasing](#releasing)):

| Command | What it does |
|---|---|
| `npm run bump -- patch|minor|major|x.y.z` | Raise the version in every file that stores it |
| `npm run release` | Build every artifact into `release/` with versioned names and checksums |

<details>
<summary>Other scripts</summary>

| Command | What it does |
|---|---|
| `npm run typecheck` | Type-check both the browser and VS Code code |
| `npm run build:site` | Build the landing page into `dist/site` (static files; open `dist/site/index.html` or host the folder) |
| `SITE_URL=https://example.com/path/ npm run build:site` | Same, with an absolute `og:image` URL (crawlers need one; trailing slash required) |
| `npm run zip` | Also write `dist/sakuga-type-chrome.zip` and `-firefox.zip` |
| `npm run zip:source` | Write `dist/sakuga-type-source.zip` (tracked files except `site/`), for Firefox AMO's source requirement |
| `npm run package:vscode` | Build and package `vscode/sakuga-type-<version>.vsix` |
| `npm run lint:firefox` | Lint the Firefox build with `web-ext` |
| `npm run og` | Regenerate the 1200×630 social preview image (`assets/store/og-image-1200x630.png`) |
| `npm run icons` | Regenerate the logo and icon PNGs from `scripts/make-icons.mjs` |

</details>

### Run it locally

**Chrome**
1. Open `chrome://extensions` and turn on **Developer mode**.
2. **Load unpacked** → choose the `dist/chrome` folder.
3. To try `test/fixtures.html` from disk, open the extension's *Details* and enable **Allow access to file URLs**. After a rebuild, click the reload icon on the extension and refresh the page.

**Firefox**
1. Run `npm run firefox` (needs network on first run: it uses `npx web-ext`), or open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** → pick `dist/firefox/manifest.json`.
2. In `about:addons` → the extension → **Permissions**, make sure access to websites is allowed. Firefox Manifest V3 can leave it off by default, and then nothing is injected.
3. Temporary add-ons are removed when Firefox restarts.

**VS Code**
1. Open this repository in VS Code and press **F5**, choosing *Run VS Code extension*. A second window opens with the extension active.
2. Or run `npm run package:vscode` and install the `.vsix` with *Extensions: Install from VSIX…*.

## Testing

There are no automated behavior tests yet; this is the honest state. What exists:

- `npm test` type-checks and builds all targets. It catches broken types and bundling, **not** misplaced effects.
- `test/fixtures.html` is the manual test page: text, email, password (must *not* animate), a wrapping/scrolling textarea, `contenteditable`, a scrolled container, shadow DOM, three kinds of iframe (srcdoc, file, about:blank), and disabled/readonly inputs (must *not* animate). The page loads no script of its own, so every effect you see comes from the installed extension.
- In VS Code, type in a file: near the top of the file (effects should fall down, not be clipped), mid-file, at end of line, with a long line, and with different `editor.fontSize` / `editor.lineHeight`.
- In Google Docs and Slides, type, delete, press Enter, cut and paste in a blank file. Arrow keys, shortcuts and Viewing mode must *not* animate.

A good change is checked by hand on **Chrome, Firefox and VS Code** when it touches shared code (`src/core`). Automated tests, such as Playwright for caret positioning, are welcome contributions.

## Contributing

Contributions are welcome: bug reports, new effects, fixes for specific sites or editors, tests, translations.

1. **Open an issue first** for anything bigger than a small fix, so we can agree on the direction. For bugs, include the browser or VS Code version, the site or editor, a description of where the effect appeared versus where the caret was, and a screenshot if you can.
2. Fork, then create a branch from `main` (`fix/textarea-drift`, `feat/new-word`).
3. `npm install`, make your change, and run `npm test`.
4. Test by hand as described above. For shared code, test in more than one target and say which ones you tried in the PR.
5. Open a pull request that says what changed and why. Keep it focused: one thing per PR.

Guidelines:
- **Stay out of the user's way.** Effects must not cover the text being typed, must never throw into the host page (the engine already guards each effect), and must stay off for password fields.
- **No network, no data collection.** The extension needs no network permission. Please keep it that way.
- Keep the browser build free of runtime dependencies. Dev dependencies are fine.
- Generated files: `src/core/words.ts` (lettering) and `public/icons/*` are generated or copied; don't edit by hand. Change `scripts/make-icons.mjs` and run `npm run icons` for the icons.
- Anything adapted from another project needs its license added to `THIRD_PARTY_NOTICES.md`.

By contributing you agree that your contribution is released under the MIT license of this project.

## Releasing

The version is stored in `package.json`, `vscode/package.json` and `package-lock.json`; the browser manifests read it from `package.json` when built. `npm run bump` keeps them in sync, and `npm run release` refuses to run if they disagree.

```bash
npm run bump -- patch                  # or minor / major / an exact x.y.z
git commit -am "release: v0.1.2"       # use the version bump printed
git tag v0.1.2
git push && git push --tags
```

Pushing the tag starts `.github/workflows/release.yml`, which runs `npm run release` on a clean checkout and attaches the VS Code `.vsix`, the Chrome and Firefox zips, the source zip and `SHA256SUMS.txt` to a GitHub Release. The workflow fails if the tag and `package.json` do not match.

You can run `npm run release` locally to inspect the files in `release/` first (it needs a clean working tree; `--allow-dirty` skips that for a trial run). Uploading to the Chrome Web Store, Firefox Add-ons and the VS Code Marketplace stays manual. Versions are plain `x.y.z`, because browser manifests do not accept suffixes like `-beta.1`, and a store version cannot be reused once uploaded.

## Roadmap

- Share the "recipes" (when each effect fires) between browsers and VS Code. Today they are written twice.
- Automated tests for caret positioning.
- More effects from sakuga-vfx. Slashes, rings and speed lines are left out on purpose for now: they are too big for typing.
- Publishing: Chrome Web Store, Firefox Add-ons and VS Code Marketplace are done. Still to do: Open VSX.

## Privacy

To place an effect, Sakuga Type measures where the caret is, which means it briefly reads the text of the field you are typing in. That text is never stored, logged, or sent anywhere, and password fields are ignored entirely. The only thing saved is your own settings (on/off, sites you turned it off on, style choices) in the browser's local extension storage.

## License

[MIT](LICENSE). Adapted parts of sakuga-vfx remain under its MIT license; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
