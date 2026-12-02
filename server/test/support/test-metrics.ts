import { ClientMetrics, type Glyph, type MetricsTable } from '../../src/world/client-metrics.ts';

/**
 * A made-up font and made-up art sizes, for the tests: nothing here is read
 * from or copied out of the client's files. The numbers are chosen to be
 * easy to add up by hand.
 *
 * Unicode font 1 (the body): every printable letter is 6 pixels on, but
 * `i l . , : ; ! | '` (3), capitals (7) and `m w M W @` (9); no glyph for the
 * space, so it is the client's 8. Letters are 12 tall, those that hang below
 * (`g j p q y`) 14. Font 0 (`<big>`) is a pixel wider a letter and 15 tall;
 * font 2 (`<small>`) a pixel narrower and 10 tall. No glyph for "…".
 *
 * The art: frames (nine pictures from their number) whose corners are 10 by
 * 10 (5054), 3 by 3 (3000), 2 by 2 (9350); buttons 28 by 20; the tick box 18
 * by 18; round buttons 16 by 16; item 0x0EED 20 by 20 with its pixels in the
 * box from 5,5 to 14,14.
 */
export function testFont(extra: number, tall: number): Record<string, Glyph> {
  const glyphs: Record<string, Glyph> = {};
  for (let code = 33; code < 127; code++) {
    const char = String.fromCharCode(code);
    const advance = "il.,:;!|'".includes(char)
      ? 3
      : 'mwMW@'.includes(char)
        ? 9
        : char >= 'A' && char <= 'Z'
          ? 7
          : 6;
    glyphs[String(code)] = [advance + extra, 'gjpqy'.includes(char) ? tall + 2 : tall];
  }
  return glyphs;
}

const frame = (base: number, corner: number, gumps: MetricsTable['gumps']): void => {
  for (let i = 0; i < 9; i++) gumps[String(base + i)] = [corner, corner];
};

export function testTable(): MetricsTable {
  const gumps: MetricsTable['gumps'] = {};
  frame(5054, 10, gumps);
  frame(3000, 3, gumps);
  frame(9350, 2, gumps);
  for (const id of [4005, 4006, 4007, 4014, 4016, 4017, 4019, 4023, 4025, 5220, 2103, 2104])
    gumps[String(id)] = [28, 20];
  gumps['210'] = [18, 18];
  gumps['211'] = [18, 18];
  gumps['208'] = [16, 16];
  gumps['209'] = [16, 16];
  gumps['2624'] = [200, 200];
  return {
    version: 1,
    files: {},
    unicode: { '0': testFont(1, 15), '1': testFont(0, 12), '2': testFont(-1, 10) },
    ascii: [
      Array.from({ length: 224 }, (_, i) => [i === 0 ? 4 : 5, 10] as const),
      Array.from({ length: 224 }, (_, i) => [i === 0 ? 6 : 8, 14] as const),
    ],
    gumps,
    items: { [String(0x0eed)]: [20, 20, 5, 5, 14, 14] },
  };
}

/** The tests' metrics: the made-up font and art. */
export const testMetrics = (): ClientMetrics => new ClientMetrics(testTable());
