import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { color16To32, measureText, renderGump } from '@uojs/protocol/gump-render';
import { ClientMetrics, readUnicodeFont, type MetricsTable } from '../src/world/client-metrics.ts';
import { ClientArt } from '../src/world/client-art.ts';
import { encodePng } from './support/png.ts';
import { GOLDENS_DIR, parseGolden } from './support/window-goldens.ts';

/**
 * Windows drawn from the client's own files: the client folder the AOS
 * shard is set to read (its config.json's uoDataDir), or the one
 * UOJS_CLIENT_DIR names; where there is none, these are skipped. Nothing
 * of the client's is kept: with RENDER_PNG=1 the windows are written as
 * pictures to .cache/window-renders/, to be looked at.
 */

function clientFolder(): string | undefined {
  const named = process.env['UOJS_CLIENT_DIR'];
  if (named) return existsSync(named) ? named : undefined;
  try {
    const config = JSON.parse(
      readFileSync(new URL('../shards/aos/config.json', import.meta.url), 'utf8'),
    ) as { uoDataDir?: unknown };
    const dir = typeof config.uoDataDir === 'string' ? config.uoDataDir : undefined;
    return dir && existsSync(join(dir, 'hues.mul')) ? dir : undefined;
  } catch {
    return undefined;
  }
}
const CLIENT = clientFolder();
const skip = CLIENT ? false : 'no client folder to draw from';

/** The first window of a golden, as its layout and lines. */
function goldenWindow(name: string): { layout: string; lines: string[] } {
  const body =
    [...parseGolden(readFileSync(join(GOLDENS_DIR, `${name}.txt`), 'utf8')).values()][0] ?? '';
  const [layout = '', meta = '{}'] = body.split('\n');
  return { layout, lines: (JSON.parse(meta) as { lines: string[] }).lines };
}

describe("windows drawn from the client's files", { skip }, () => {
  const art = new ClientArt(CLIENT ?? '');
  const keep = (
    name: string,
    r: { width: number; height: number; data: Uint8ClampedArray },
  ): void => {
    if (process.env['RENDER_PNG'] !== '1') return;
    const dir = join(import.meta.dirname, '..', '..', '.cache', 'window-renders');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `client-${name}.png`), encodePng(r.width, r.height, r.data));
  };

  test('the folder has what windows are drawn from; its words read, packed or not', () => {
    const summary = art.summary();
    assert.ok(summary.gumps && summary.items, 'gump and item art');
    assert.ok(summary.hues >= 3000 && summary.fonts.includes(1));
    assert.equal(art.cliloc(1011036), 'OKAY');
    assert.equal(art.cliloc(1011012), 'CANCEL');
  });

  test("a framed window (the cleanup's): the frame's centre tiled from the art, its words in the first hue's near black, as wide as the layout engine measures them", () => {
    // A window of its own, so no game window's look moving under it changes what is tested: the standard frame and a title at 20,14.
    const layout = '{ resizepic 0 0 5054 340 206 }{ text 20 14 0 0 }';
    const lines = ['A framed window'];
    const r = renderGump(layout, lines, art);
    assert.deepEqual(r.problems, []);
    keep('framed', r);
    // The frame 5054: its centre (5058) tiled from inside its top left corner.
    const corner = art.gump(5054)!;
    const centre = art.gump(5058)!;
    for (const [x, y] of [
      [100, 120],
      [300, 140],
    ] as const) {
      const c16 =
        centre.pixels[
          ((y - corner.height) % centre.height) * centre.width + ((x - corner.width) % centre.width)
        ]!;
      if (c16 === 0) continue;
      const c = color16To32(c16);
      const at = (y * r.width + x) * 4;
      assert.deepEqual(
        [...r.data.slice(at, at + 4)],
        [c & 0xff, (c >> 8) & 0xff, (c >> 16) & 0xff, 255],
        `${x},${y}`,
      );
    }
    // The title at 20,14 in hue 0: the first hue's 31st shade.
    const ink = color16To32(art.hues()![30]!);
    let inked = 0;
    for (let y = 14; y < 32; y++)
      for (let x = 20; x < 80; x++) {
        const at = (y * r.width + x) * 4;
        if (
          r.data[at] === (ink & 0xff) &&
          r.data[at + 1] === ((ink >> 8) & 0xff) &&
          r.data[at + 3] === 255
        )
          inked++;
      }
    assert.ok(inked > 20, `${inked} pixels of ink`);
  });

  test('every kind of control, and the dark panels of a bulk order book, drawn without a fault', () => {
    for (const name of ['windows', 'bulk-order-books', 'ml-collections', 'tol-auction-safe']) {
      const { layout, lines } = goldenWindow(name);
      const r = renderGump(layout.replace(/<time left>/g, '1153089'), lines, art);
      assert.deepEqual(r.problems, [], name);
      keep(name, r);
    }
  });

  test("words measured in the client's fonts as the layout engine measures them, and wrapped as it wraps them", () => {
    const unicode: MetricsTable['unicode'] = {};
    for (const font of [0, 1, 2])
      unicode[String(font)] = readUnicodeFont(
        readFileSync(join(CLIENT ?? '', font === 0 ? 'unifont.mul' : `unifont${font}.mul`)),
      );
    const metrics = new ClientMetrics({
      version: 1,
      files: {},
      unicode,
      ascii: [],
      gumps: {},
      items: {},
    });
    for (const words of [
      'Runebook',
      'Charges: 2 / 6',
      'Recall (charge)',
      'The Wanderer’s Óld Wâgon',
      'WWW iii ...',
    ])
      assert.equal(measureText(art, words).width, metrics.measure(words).width + 4, words);
    for (const [words, width] of [
      [
        'Dye the whole house in this hue? It cannot be undone, and costs a great deal of gold.',
        160,
      ],
      [
        'A <b>bold</b> word, a <big>big</big> one and a <small>small</small> one, wrapped narrow.',
        90,
      ],
      ['First line<br>second line, which is longer than the box is wide<br>third', 120],
    ] as const)
      // The same lines. (Not always the same widths: the client counts the first letter of a line it
      // wrapped at a space as wide as the letter that ran over, and centres by that.)
      assert.deepEqual(
        measureText(art, words, { html: true, maxWidth: width }).lines.map((line) => line.text),
        metrics.wrap(words, width, { html: true }).map((line) => line.text),
        words,
      );
  });
});
