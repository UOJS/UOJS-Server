import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { after, describe, test } from 'node:test';
import {
  TIME_LEFT,
  formatWindows,
  normalise,
  parseGolden,
  writeGolden,
} from './support/window-goldens.ts';

/**
 * The window goldens (support/window-goldens.ts): what a test file's windows
 * are kept as, and a test file of its own run as the suite runs one, which
 * passes while its windows are as its golden has them and fails when one is
 * changed.
 */

const dirs: string[] = [];
after(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

describe('the settled form', () => {
  test("serials are numbered by first showing, the wall clock's times and an auction's time left are left out", () => {
    const settled = normalise(
      [
        {
          type: 0x5001,
          at: [10, 20],
          layout: '{ tilepic 1 2 3 }{ itemproperty 1073741900 }{ itemproperty 1073741850 }',
          lines: ['Bid at 2026-11-29 13:45:02', 'x'],
        },
        {
          type: 0x5001,
          at: [10, 20],
          layout: '{ itemproperty 1073741850 }{ xmfhtmltok 1 2 3 4 0 0 20083 1153091 @7@ }',
          lines: [],
        },
      ],
      TIME_LEFT,
    );
    assert.deepEqual(
      settled.map((one) => one.layout),
      [
        '{ tilepic 1 2 3 }{ itemproperty #1 }{ itemproperty #2 }',
        '{ itemproperty #2 }{ xmfhtmltok 1 2 3 4 0 0 20083 <time left> @n@ }',
      ],
    );
    assert.deepEqual(settled[0]?.lines, ['Bid at <time>', 'x']);
    assert.equal(
      formatWindows([settled[1]!]),
      '{ itemproperty #2 }{ xmfhtmltok 1 2 3 4 0 0 20083 <time left> @n@ }\n{"type":20481,"at":[10,20],"lines":[]}',
    );
  });

  test('a golden is sections by test, read back as written', () => {
    const sections = new Map([
      ['a suite > a test', '{ text 0 0 0 0 }\n{"type":1,"at":[0,0],"lines":["x"]}'],
      ['another', '{ page 1 }\n{"type":1,"at":[0,0],"lines":[]}'],
    ]);
    assert.deepEqual(parseGolden(writeGolden(sections)), sections);
    assert.deepEqual(parseGolden(writeGolden(sections).replaceAll('\n', '\r\n')), sections);
  });
});

/** A test file of its own, showing a window whose words the environment says. */
const FIXTURE = (support: string): string => `
import { test } from 'node:test';
import { scene } from '${pathToFileURL(join(support, 'scene.ts')).href}';
import { recordWindows } from '${pathToFileURL(join(support, 'window-goldens.ts')).href}';

recordWindows('fixture', { dir: process.env.GOLDENS });

test('shows a window', () => {
  const s = scene();
  const who = s.scripts.being(s.person(1, 'Pat', 30, 30));
  who.showThen(
    { width: 200, height: 100, kind: 3, at: [5, 6], parts: [{ x: 10, y: 10, text: process.env.WORDS ?? 'Hello' }] },
    () => undefined,
  );
});

test('shows nothing', () => {});
`;

describe('a test file held to its golden', () => {
  const dir = mkdtempSync(join(tmpdir(), 'uojs-goldens-'));
  dirs.push(dir);
  // .mts: the folder has no package.json to say its files are modules.
  const file = join(dir, 'fixture.test.mts');
  writeFileSync(file, FIXTURE(join(import.meta.dirname, 'support')));
  const golden = join(dir, 'fixture.txt');
  // Run as the suite runs a file, not as a part of this one's run.
  const { NODE_TEST_CONTEXT: _context, ...outside } = process.env;
  const run = (env: Record<string, string>): { ok: boolean; out: string } => {
    const result = spawnSync(process.execPath, ['--test', file], {
      env: { ...outside, GOLDENS: dir, ...env },
      encoding: 'utf8',
      timeout: 120_000,
    });
    return { ok: result.status === 0, out: `${result.stdout}${result.stderr}` };
  };

  test('UPDATE_GOLDENS=1 writes it from what is sent; run again, it passes', () => {
    const written = run({ UPDATE_GOLDENS: '1' });
    assert.ok(written.ok, written.out);
    assert.ok(existsSync(golden));
    const text = readFileSync(golden, 'utf8');
    assert.match(
      text,
      /^=== shows a window\n\{ resizepic 0 0 5054 200 100 \}\{ text 10 10 0 0 \}\n/,
    );
    assert.match(text, /"type":20483,"at":\[5,6\],"lines":\["Hello"\]/);
    assert.ok(!text.includes('shows nothing'), 'a test that sends no window has no section');
    assert.ok(run({}).ok);
  });

  test('a window changed fails its test, saying where', () => {
    const { ok, out } = run({ WORDS: 'Goodbye' });
    assert.equal(ok, false);
    assert.match(out, /shows a window: its windows are not those of its golden/);
    assert.match(out, /golden: .*"Hello"/);
    assert.match(out, /now: {4}.*"Goodbye"/);
  });

  test('a section for a test no longer there fails, unless tests are picked out by name', () => {
    writeFileSync(
      golden,
      `${readFileSync(golden, 'utf8')}\n=== gone\n{ text 0 0 0 0 }\n{"type":1,"at":[0,0],"lines":[]}\n`,
    );
    const { ok, out } = run({});
    assert.equal(ok, false);
    assert.match(out, /windows of tests no longer here/);
    const picked = spawnSync(process.execPath, ['--test', '--test-name-pattern=window', file], {
      env: { ...outside, GOLDENS: dir },
      encoding: 'utf8',
      timeout: 120_000,
    });
    assert.equal(picked.status, 0, `${picked.stdout}`);
    // Written afresh with only some picked out, the others' sections are kept.
    const update = spawnSync(process.execPath, ['--test', '--test-name-pattern=window', file], {
      env: { ...outside, GOLDENS: dir, UPDATE_GOLDENS: '1' },
      encoding: 'utf8',
      timeout: 120_000,
    });
    assert.equal(update.status, 0);
    assert.ok(readFileSync(golden, 'utf8').includes('=== gone'));
    // Written afresh whole, they go.
    assert.ok(run({ UPDATE_GOLDENS: '1' }).ok);
    assert.ok(!readFileSync(golden, 'utf8').includes('=== gone'));
  });
});
