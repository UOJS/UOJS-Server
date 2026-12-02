import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, afterEach, beforeEach } from 'node:test';
import { readGump } from '@uojs/protocol';
import { useClientMetrics } from '../../src/world/client-metrics.ts';
import { sentPackets } from './scene.ts';
import { testMetrics } from './test-metrics.ts';

/**
 * Golden layouts: every window a test file sends (0xB0 or 0xDD, read back
 * as the client reads either), kept as its layout text and lines, with its
 * kind and where it opens, test by test, in
 * `server/test/goldens/windows/<name>.txt`. A test whose windows come out
 * different from its golden fails, saying where; so a window moved onto
 * another way of drawing it is proved to be sent exactly as before, and one
 * changed on purpose shows its change in review. The goldens hold no client
 * art, only the command strings and words a server sends.
 *
 * At the top of a test file:
 *
 *     recordWindows('runebook');
 *
 * `UPDATE_GOLDENS=1 node --test server/test/runebook.test.ts` writes the
 * golden afresh from what the tests send now (only for the tests that ran
 * and passed, with any others kept when a pattern picks some out).
 *
 * What would differ from one run to the next, or with the tests around it, is
 * written in a settled form (see `normalise`):
 * - the serials of things whose tooltips a window shows (`itemproperty`),
 *   numbered in the order a test's windows first show them;
 * - dates and times of the wall clock, as `<time>`;
 * - with `settle`, what a file's own windows have of the wall clock (an
 *   auction's time left: `TIME_LEFT`).
 * A window whose words come from a roll is pinned by the test with `withLuck`.
 * Windows laid out by the server (`_ui`) are measured in the tests' made-up
 * font and art (test-metrics.ts), so a golden is the same on every machine.
 */

export const GOLDENS_DIR = join(import.meta.dirname, '..', 'goldens', 'windows');

/** One window as the client is sent it: its kind (the gump's type), where it opens, its layout and its lines; not its serial. */
export interface RecordedWindow {
  type: number;
  at: readonly [x: number, y: number];
  layout: string;
  lines: readonly string[];
}

/** Every window sent while `recording` is set, as the client reads it. */
let recording: RecordedWindow[] | undefined;
const WATCHING = Symbol.for('uojs.windowGoldens');
const watched = globalThis as { [WATCHING]?: true };
if (!watched[WATCHING]) {
  watched[WATCHING] = true;
  sentPackets.add((packet) => {
    if (!recording || (packet[0] !== 0xb0 && packet[0] !== 0xdd)) return;
    const { typeId, x, y, layout, lines } = readGump(packet);
    recording.push({ type: typeId, at: [x, y], layout, lines });
  });
}

/**
 * For windows that count down by the wall clock (an auction's time left, by
 * `Date.now()`): the client's "~1_val~ minutes / hours / days / weeks"
 * (1153089 to 1153092) with its number, as `<time left>`.
 */
export const TIME_LEFT = (text: string): string =>
  text.replace(/\b115(?:3089|3090|3091|3092) @\d+@/g, '<time left> @n@');

const DATE_TIME = /\b\d{4}-\d\d-\d\d[ T]\d\d:\d\d(?::\d\d(?:\.\d+)?)?Z?\b/g;

/**
 * A test's windows in their settled form: the serials whose tooltips they
 * show numbered by first showing (`#1`, `#2`), and wall-clock times as `<time>`.
 */
export function normalise(
  windows: readonly RecordedWindow[],
  settle: (text: string) => string = (text) => text,
): RecordedWindow[] {
  const serials = new Map<string, string>();
  const serial = (n: string): string => {
    let named = serials.get(n);
    if (!named) serials.set(n, (named = `#${serials.size + 1}`));
    return named;
  };
  return windows.map(({ type, at, layout, lines }) => ({
    type,
    at,
    layout: settle(
      layout
        .replace(/\{ itemproperty (\d+) \}/g, (_all, n: string) => `{ itemproperty ${serial(n)} }`)
        .replace(DATE_TIME, '<time>'),
    ),
    lines: lines.map((line) => settle(line.replace(DATE_TIME, '<time>'))),
  }));
}

/** A test's windows as its golden has them. */
export function formatWindows(windows: readonly RecordedWindow[]): string {
  return windows
    .map(({ type, at, layout, lines }) => {
      assert.ok(!layout.includes('\n'), 'a layout is one line');
      return `${layout}\n${JSON.stringify({ type, at, lines })}`;
    })
    .join('\n');
}

const HEADING = '=== ';

/** A golden file's sections, by the full name of the test whose windows each is. */
export function parseGolden(text: string): Map<string, string> {
  const sections = new Map<string, string>();
  let name: string | undefined;
  let body: string[] = [];
  const close = (): void => {
    if (name !== undefined) sections.set(name, body.join('\n'));
  };
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    if (line.startsWith(HEADING)) {
      close();
      name = line.slice(HEADING.length);
      body = [];
    } else if (name !== undefined && line !== '') body.push(line);
  }
  close();
  return sections;
}

export function writeGolden(sections: ReadonlyMap<string, string>): string {
  return [...sections].map(([name, body]) => `${HEADING}${name}\n${body}\n`).join('\n');
}

/** Whether the run picks some tests out by name, or only some: then the tests that did not run keep their sections. */
const picked = (): boolean =>
  [...process.execArgv, ...process.argv].some(
    (arg) =>
      arg.startsWith('--test-name-pattern') ||
      arg.startsWith('--test-skip-pattern') ||
      arg === '--test-only',
  );

/**
 * Records the windows each test of this file sends and holds them to the
 * golden `name`: called once, at the top of a test file.
 */
export function recordWindows(
  name: string,
  options: { dir?: string; settle?: (text: string) => string } = {},
): void {
  // Windows laid out by the server are measured in the tests' made-up font, wherever the tests run.
  useClientMetrics(testMetrics());
  const dir = options.dir ?? GOLDENS_DIR;
  const file = join(dir, `${name}.txt`);
  const update = process.env['UPDATE_GOLDENS'] === '1';
  const golden = existsSync(file) ? parseGolden(readFileSync(file, 'utf8')) : new Map();
  const now = new Map<string, string>();
  const ran = new Set<string>();

  beforeEach(() => {
    recording = [];
  });

  afterEach((t) => {
    const windows = recording ?? [];
    recording = undefined;
    ran.add(t.fullName);
    // A test that failed is not held to its golden (its windows may have stopped short); node's types lack `passed`.
    if ((t as { passed?: boolean }).passed === false) return;
    if (windows.length > 0) now.set(t.fullName, formatWindows(normalise(windows, options.settle)));
    if (update) return;
    const want = golden.get(t.fullName);
    const got = now.get(t.fullName);
    if (want === got) return;
    const how =
      want === undefined
        ? 'it sends windows its golden does not have'
        : got === undefined
          ? 'it sends no windows, and its golden has some'
          : 'its windows are not those of its golden';
    assert.fail(
      `${t.fullName}: ${how} (server/test/goldens/windows/${name}.txt). If that is meant, ` +
        `write it afresh with UPDATE_GOLDENS=1.\n${firstDifference(want ?? '', got ?? '')}`,
    );
  });

  after(() => {
    if (update) {
      const sections = new Map<string, string>();
      // Kept in the order of the golden, then the new ones in the order they ran.
      const keep = picked();
      for (const [test, body] of golden)
        if (now.has(test)) sections.set(test, now.get(test) as string);
        else if (keep && !ran.has(test)) sections.set(test, body);
      for (const [test, body] of now) if (!sections.has(test)) sections.set(test, body);
      mkdirSync(dir, { recursive: true });
      writeFileSync(file, writeGolden(sections));
      return;
    }
    if (picked()) return;
    const stale = [...golden.keys()].filter((test) => !ran.has(test));
    assert.deepEqual(
      stale,
      [],
      `server/test/goldens/windows/${name}.txt has windows of tests no longer here: write it afresh with UPDATE_GOLDENS=1`,
    );
  });
}

/** Where two goldens first part, as a line of each. */
function firstDifference(want: string, got: string): string {
  const a = want.split('\n');
  const b = got.split('\n');
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] === b[i]) continue;
    const from = (line: string | undefined): string => {
      if (line === undefined) return '(nothing)';
      const other = (a[i] === line ? b[i] : a[i]) ?? '';
      let at = 0;
      while (at < line.length && line[at] === other[at]) at++;
      const start = Math.max(0, at - 60);
      return `${start > 0 ? '…' : ''}${line.slice(start, at + 140)}`;
    };
    return `line ${i + 1} of the test's windows:\n  golden: ${from(a[i])}\n  now:    ${from(b[i])}`;
  }
  return '';
}
