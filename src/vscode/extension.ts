import * as vscode from 'vscode';
import { setTheme } from '../core/fx';
import type { Caret, KeyKind, RecipeOptions } from '../core/presets';
import { isIntensity, isTheme, isWordRate, type Intensity, type Theme, type WordRate } from '../core/tune';
import { Spawner } from './effects';
import { createStudio } from './studio';

// Only decorate real code editors. Output channels, the debug console, etc. also fire document changes.
const SCHEMES = new Set(['file', 'untitled', 'vscode-remote', 'vscode-vfs', 'vscode-notebook-cell']);

interface Config {
  enabled: boolean;
  words: boolean;
  intensity: Intensity;
  wordRate: WordRate;
  theme: Theme;
}

function readConfig(): Config {
  const c = vscode.workspace.getConfiguration('sakugaType');
  const intensity = c.get<string>('intensity', 'normal');
  const wordRate = c.get<string>('wordRate', 'sometimes');
  const theme = c.get<string>('theme', 'lavender');
  return {
    enabled: c.get('enabled', true),
    words: c.get('words', true),
    intensity: isIntensity(intensity) ? intensity : 'normal',
    wordRate: isWordRate(wordRate) ? wordRate : 'sometimes',
    theme: isTheme(theme) ? theme : 'lavender',
  };
}

/** Monaco's line height: 0 = automatic (a ratio of the font size), < 8 = a multiplier, otherwise pixels. */
function lineHeightOf(doc: vscode.TextDocument): number {
  const c = vscode.workspace.getConfiguration('editor', doc.uri);
  const fontSize = c.get<number>('fontSize', 14);
  const lh = c.get<number>('lineHeight', 0);
  if (lh === 0) return Math.round(fontSize * (process.platform === 'darwin' ? 1.5 : 1.35));
  return lh < 8 ? Math.round(lh * fontSize) : lh;
}

// an auto-closed pair is typed as both characters at once, with the caret between them
const PAIRS = new Set(['()', '[]', '{}', '<>', '""', "''", '``']);

/** Where is the caret after this change was applied? */
function caretAfter(change: vscode.TextDocumentContentChangeEvent): vscode.Position {
  const lines = change.text.split(/\r\n|\r|\n/);
  const start = change.range.start;
  if (lines.length > 1) return new vscode.Position(start.line + lines.length - 1, lines[lines.length - 1].length);
  const typed = PAIRS.has(change.text) ? 1 : change.text.length;
  return new vscode.Position(start.line, start.character + typed);
}

function kindOf(change: vscode.TextDocumentContentChangeEvent): KeyKind | 'chunk' | null {
  if (change.text === '') return change.rangeLength <= 0 ? null : change.rangeLength <= 2 ? 'delete' : 'chunk';
  if (/^(\r\n|\r|\n)/.test(change.text)) return 'enter'; // newline + auto-indent
  return change.text.length <= 2 ? 'type' : 'chunk'; // 1-2 chars: a key press (2 = auto-closed pair)
}

const squash = (s: string) => s.replace(/\s+/g, '');
const newlines = (s: string) => s.split('\n').length - 1;

/**
 * A bigger edit is a paste or a cut only when it matches the clipboard. VS Code does not say where an edit came from,
 * and the same kind of edit also comes from a snippet, a completion, a formatter or deleting a selection.
 */
async function chunkKind(change: vscode.TextDocumentContentChangeEvent): Promise<KeyKind | null> {
  const clip = await vscode.env.clipboard.readText();
  if (!clip) return null;
  if (change.text === '') {
    // a cut: what was removed is on the clipboard. Only its length is known here, and line ends may be \r\n on
    // one side and \n on the other, so allow one character per line of difference.
    return Math.abs(clip.length - change.rangeLength) <= newlines(clip) ? 'cut' : null;
  }
  // a paste: VS Code may re-indent pasted lines, so compare without whitespace
  return change.text === clip || squash(change.text) === squash(clip) ? 'paste' : null;
}

/**
 * The recipes place effects around a caret, in px. Here the caret is drawn far from 0 on the x axis, so the browser's
 * "keep words inside the window" clamp never moves anything (VS Code does not tell us where the caret is in px), and
 * at its real distance from the top of the editor on the y axis, so words still drop below the line near the top.
 */
const X0 = 10000;

export function activate(context: vscode.ExtensionContext): void {
  const spawner = new Spawner();
  let cfg = readConfig();
  setTheme(cfg.theme);

  const opts: RecipeOptions = { viewWidth: () => X0 * 2 };
  const applyConfig = () => {
    opts.intensity = cfg.intensity;
    opts.words = cfg.words;
    opts.wordRate = cfg.wordRate;
    setTheme(cfg.theme);
  };
  applyConfig();
  const studio = createStudio(opts);

  const play = (editor: vscode.TextEditor, at: vscode.Position, kind: KeyKind) => {
    const lineHeight = lineHeightOf(editor.document);
    const first = editor.visibleRanges[0]?.start.line ?? 0;
    const top = Math.max(0, at.line - first) * lineHeight;
    const caret: Caret = { x: X0, top, bottom: top + lineHeight };
    studio.recipes.keystroke(caret, kind);
    const sprite = studio.take();
    if (sprite) spawner.spawn(editor, at, sprite, { left: sprite.x - X0, top: sprite.y - top });
  };

  // ── events ───────────────────────────────────────────────────────────────────────────────────
  const reduceMotion = () => vscode.workspace.getConfiguration('workbench').get<string>('reduceMotion') === 'on';

  context.subscriptions.push(
    spawner,

    vscode.workspace.onDidChangeTextDocument((e) => {
      if (!cfg.enabled || reduceMotion()) return;
      if (e.reason !== undefined) return; // undo / redo
      if (e.contentChanges.length === 0 || e.contentChanges.length > 3) return; // multi-cursor floods, formatters
      if (!SCHEMES.has(e.document.uri.scheme)) return;

      const editor = vscode.window.activeTextEditor;
      if (!editor || editor.document !== e.document) return; // edits made by something else, in another file

      const change = e.contentChanges[0];
      const kind = kindOf(change);
      if (!kind) return;
      const at = caretAfter(change);
      if (kind !== 'chunk') return play(editor, at, kind);
      chunkKind(change).then(
        (k) => {
          if (k && cfg.enabled && vscode.window.activeTextEditor === editor) play(editor, at, k);
        },
        () => {},
      );
    }),

    vscode.workspace.onDidChangeConfiguration((e) => {
      if (!e.affectsConfiguration('sakugaType')) return;
      cfg = readConfig();
      applyConfig();
      if (!cfg.enabled) spawner.clear();
      refreshStatus();
    }),

    vscode.window.onDidChangeActiveTextEditor(() => spawner.clear()),
  );

  // ── status bar + command ─────────────────────────────────────────────────────────────────────
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 0);
  status.command = 'sakugaType.toggle';
  const refreshStatus = () => {
    status.text = cfg.enabled ? '$(sparkle) Sakuga' : '$(circle-slash) Sakuga';
    status.tooltip = cfg.enabled ? 'Sakuga Type is on. Click to turn off.' : 'Sakuga Type is off. Click to turn on.';
  };
  refreshStatus();
  status.show();

  context.subscriptions.push(
    status,
    vscode.commands.registerCommand('sakugaType.toggle', async () => {
      await vscode.workspace
        .getConfiguration('sakugaType')
        .update('enabled', !readConfig().enabled, vscode.ConfigurationTarget.Global);
    }),
  );
}

export function deactivate(): void {}
