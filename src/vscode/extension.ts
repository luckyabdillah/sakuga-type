import * as vscode from 'vscode';
import { Combo } from '../core/combo';
import { rnd } from '../core/math';
import { WORD_RATE_FACTOR, isIntensity, isTheme, isWordRate, type Intensity, type Theme, type WordRate } from '../core/tune';
import { Spawner, type Placement } from './effects';
import * as svg from './svg';

type Kind = 'type' | 'delete' | 'enter';

// Only decorate real code editors. Output channels, the debug console, etc. also fire document changes.
const SCHEMES = new Set(['file', 'untitled', 'vscode-remote', 'vscode-vfs', 'vscode-notebook-cell']);

const pick = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];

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

/** Same intent as the browser levels (src/core/presets.ts): soft = same look, less of everything. */
const LEVELS = {
  // heat: per combo tier, extra chance of chips and of glints
  normal: { shards: 0.45, kira: 0.5, smallBurst: 0.1, wordEvery: [9, 15], minGap: 1400, wordSize: [46, 58], enterBurst: true, heat: [0.12, 0.15] },
  soft: { shards: 0, kira: 0.15, smallBurst: 0, wordEvery: [20, 32], minGap: 3500, wordSize: [40, 48], enterBurst: false, heat: [0, 0.05] },
} as const;

/** Monaco's line height: 0 = automatic (a ratio of the font size), < 8 = a multiplier, otherwise pixels. */
function lineHeightOf(doc: vscode.TextDocument): number {
  const c = vscode.workspace.getConfiguration('editor', doc.uri);
  const fontSize = c.get<number>('fontSize', 14);
  const lh = c.get<number>('lineHeight', 0);
  if (lh === 0) return Math.round(fontSize * (process.platform === 'darwin' ? 1.5 : 1.35));
  return lh < 8 ? Math.round(lh * fontSize) : lh;
}

/** Where is the caret after this change was applied? */
function caretAfter(change: vscode.TextDocumentContentChangeEvent): vscode.Position {
  const lines = change.text.split(/\r\n|\r|\n/);
  const start = change.range.start;
  return lines.length > 1
    ? new vscode.Position(start.line + lines.length - 1, lines[lines.length - 1].length)
    : new vscode.Position(start.line, start.character + change.text.length);
}

function kindOf(change: vscode.TextDocumentContentChangeEvent): Kind | null {
  if (change.text === '') return change.rangeLength > 0 && change.rangeLength <= 2 ? 'delete' : null;
  if (/^(\r\n|\r|\n)/.test(change.text)) return 'enter'; // newline + auto-indent
  return change.text.length <= 2 ? 'type' : null; // 1-2 chars: a key press (2 = auto-closed bracket). Longer = paste/snippet/format.
}

export function activate(context: vscode.ExtensionContext): void {
  const spawner = new Spawner();
  let cfg = readConfig();
  svg.setTheme(cfg.theme);
  const lv = () => LEVELS[cfg.intensity];
  // keystrokes between words and the shortest time between them, after the word rate
  const every = (): [number, number] => {
    const k = WORD_RATE_FACTOR[cfg.wordRate];
    const [a, b] = lv().wordEvery;
    return [Math.max(2, Math.round(a * k)), Math.max(3, Math.round(b * k))];
  };
  const minGap = () => lv().minGap * WORD_RATE_FACTOR[cfg.wordRate];

  // ── the recipe: same rules as the browser build ──────────────────────────────────────────────
  // Everything is thrown up and away from the line being typed so the text stays readable.
  let sinceWord = 0;
  let nextAt = rnd(9, 15);
  let lastWord = 0;
  const combo = new Combo(() => cfg.intensity);

  // Tallest sprite is ~50px. If the line has less room than that above it (the first lines of the editor),
  // everything is placed below the line and falls instead of rising, so nothing is clipped by the editor's top edge.
  const NEED = 52;

  const play = (editor: vscode.TextEditor, at: vscode.Position, kind: Kind) => {
    const lineHeight = lineHeightOf(editor.document);
    const first = editor.visibleRanges[0]?.start.line ?? 0;
    const down = (at.line - first) * lineHeight < NEED;
    const base: Placement = { lineHeight, above: !down };

    const word = (name: string, size: number, style: svg.WordStyle) => {
      const s = svg.word(name, { style, size, rot: Math.round(rnd(-9, 6)) });
      if (!s) return;
      // lettering floats to the upper right of the caret, never on the line
      spawner.spawn(editor, at, s, { ...base, dx: 8, away: 2 });
      spawner.spawn(editor, at, svg.ticks({ down }), { ...base, dx: -22 });
      lastWord = Date.now();
      sinceWord = 0;
      nextAt = rnd(every()[0], every()[1]);
    };
    const L = lv();
    const gapOk = () => Date.now() - lastWord > minGap();

    if (kind !== 'type') combo.keep(Date.now()); // Enter and deletes keep a run alive without adding to it

    if (kind === 'enter') {
      if (L.enterBurst) {
        // `at` is on the NEW line; the burst belongs to the line we just finished typing
        const prevLine = Math.max(0, at.line - 1);
        const prevDown = (prevLine - first) * lineHeight < 62;
        spawner.spawn(editor, new vscode.Position(prevLine, 0), svg.burst(), { ...base, above: !prevDown, dx: 6 });
        if (cfg.words) word('don', 56, 'hollow');
      } else if (cfg.words && gapOk()) {
        word('don', L.wordSize[1], 'hollow');
      }
      return;
    }

    if (kind === 'delete') {
      spawner.spawn(editor, at, svg.dust({ down }), base);
      return;
    }

    const step = combo.hit(Date.now());
    const heat = step.tier;
    const chips = Math.random() < L.shards + L.heat[0] * heat;
    spawner.spawn(editor, at, svg.dust({ down, shards: chips, kira: Math.random() < L.kira + L.heat[1] * heat }), base);

    if (step.milestone) {
      // combo milestone: カタカタ once the run warms up, ドドド!! with an impact when it is flying
      if (step.milestone === 'dododo' && L.enterBurst) spawner.spawn(editor, at, svg.burst({ r: 18 }), { ...base, away: 2 });
      if (cfg.words && Date.now() - lastWord > 600) word(step.milestone, step.milestone === 'katakata' ? 50 : 58, 'hollow');
      return;
    }

    if (Math.random() < L.smallBurst) spawner.spawn(editor, at, svg.burst({ r: 14 }), { ...base, away: 2 });

    if (cfg.words) {
      sinceWord++;
      if (sinceWord >= Math.min(nextAt, every()[1]) && gapOk()) {
        word(pick(svg.WORD_NAMES), rnd(L.wordSize[0], L.wordSize[1]), Math.random() < 0.5 ? 'hollow' : 'dotted');
      }
    }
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
      play(editor, caretAfter(change), kind);
    }),

    vscode.workspace.onDidChangeConfiguration((e) => {
      if (!e.affectsConfiguration('sakugaType')) return;
      cfg = readConfig();
      svg.setTheme(cfg.theme);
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
