# Sakuga Type

Manga-style typing effects in your editor, drawn by the same code as the browser version: dust, sparkles, and now and then a Japanese sound-effect word (ポン, ドン, ズザッ, カチッ…) pops up while you type. `Enter` gets a burst and a ドン, holding `Backspace` skids to a キュッ. Type fast without stopping and it builds a combo: カタカタ when it warms up, ドドド!! on long runs.

![Sakuga Type effects while typing in VS Code](https://raw.githubusercontent.com/luckyabdillah/sakuga-type/main/assets/store/vscode-demo.gif)

Everything is thrown *up and away* from the line you are typing, so your code stays readable.

## Settings

| Setting | Default | |
|---|---|---|
| `sakugaType.enabled` | `true` | Turn effects on or off. Also the status bar item (✨ Sakuga) and the command **Sakuga Type: Toggle Effects**. |
| `sakugaType.words` | `true` | Show the Japanese words. Off = only dust and sparkles. |
| `sakugaType.wordRate` | `sometimes` | How often the words show up: `rare`, `sometimes` or `often`. |
| `sakugaType.intensity` | `normal` | `soft` keeps the look with less of everything: no chips, rare sparkles, fewer and smaller words, no impact star on Enter. |
| `sakugaType.theme` | `lavender` | `ink` draws the effects in black-and-white manga ink with pink accents. |

Effects are skipped when `workbench.reduceMotion` is `on`. Nothing you type is stored or sent anywhere.

## Notes

- Effects are small animated images attached to the caret position. VS Code does not let extensions draw over the editor, so this is as close as the extension API allows. Wrapped lines, very large fonts, or unusual themes can shift them a little.
- Paste and cut get their own effect. Formatting, undo/redo and multi-cursor edits do not trigger effects.

## Credits

Inspired by [sakuga-vfx](https://github.com/finktheartist/sakuga-vfx) by Justin Finkelman (MIT). The effect shapes and the lettering come from that project; see `THIRD_PARTY_NOTICES.md`. This extension is not affiliated with or endorsed by it.
