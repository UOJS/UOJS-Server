import assert from 'node:assert/strict';
import { describe, mock, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { Astronomy } from '../scripts/game/features/astronomy/index.ts';
import { SIGHTINGS } from '../scripts/game/features/astronomy/_data.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Astronomy's and the books of lore's smaller rules: a constellation's name
 * is shown as its words, never read as markup; what else is seen in the
 * heavens is one of all its pictures; and a page of no story goes in no book.
 */

const TRAMMEL = 1;
const GAME_MINUTE_MS = 5000;
const WORLD_START = Date.UTC(1997, 8, 1);

/** Runs with the game's hour at a spot held at so. */
function atHour<T>(hour: number, spot: { map: number; x: number }, run: () => T): T {
  const offset = spot.map * 320 + Math.floor(spot.x / 16);
  const minutes = (((hour * 60 - offset) % 1440) + 1440) % 1440;
  const held = mock.method(Date, 'now', () => WORLD_START + minutes * GAME_MINUTE_MS + 1);
  try {
    return run();
  } finally {
    held.mock.restore();
  }
}

async function world() {
  const s = scene();
  s.world.maps.set(TRAMMEL, {
    id: TRAMMEL,
    name: 'Trammel',
    width: 7168,
    height: 4096,
    since: 'uor',
    fileIndex: TRAMMEL,
    tiles: undefined,
  });
  s.world.setEra('ej', { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(2000);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const astro = (): Astronomy => s.world.services.get('astronomy') as unknown as Astronomy;
  withLuck(0.3, () => astro().reset());
  /** The words of every window someone has been sent. */
  const words = (m: Mobile): string[] =>
    [...s.packets(m, 0xb0), ...s.packets(m, 0xdd)].flatMap((packet) => readGump(packet).lines);
  return { s, being, astro, words };
}

describe('astronomy', () => {
  test("a constellation's name with a < in it is shown as words, on its chart and in the ledger", async () => {
    const { s, being, astro, words } = await world();
    const pat = s.person(1, 'Pat', 10, 10);
    const one = astro().constellations()[0]!;
    assert.equal(
      typeof astro().staff('chart', { id: one.id, serial: pat.serial }),
      'string',
      'a chart of it',
    );
    const chart = being(pat)
      .pack!.contents()
      .find((thing) => thing.kind === 'star chart')!;
    assert.equal(astro().name(chart, being(pat), 'Big <u>Bear'), true);
    astro().readChart(chart, being(pat));
    assert.equal(astro().submit(chart, being(pat)), 'discovered');
    const ledger: Thing = being(pat).give('constellation ledger', 1)!;
    astro().showLedger(ledger, being(pat));
    const named = words(pat).filter((line) => line.includes('Bear'));
    assert.equal(named.length, 2, 'the chart and the ledger');
    for (const line of named) {
      assert.ok(!line.includes('<u>'), `"${line}" would be read as markup`);
      assert.ok(line.includes('Big '), 'the words are there');
    }
  });

  test('what else is in the heavens is one of all its pictures, each as likely as another', async () => {
    const { s, being, astro } = await world();
    const telescope = s.scripts.engine
      .thingsNear(
        s.scripts.engine.creatures().find((creature) => creature.kind === 'willebrord')!,
        6,
      )
      .find((thing) => thing.kind === 'personal telescope')!;
    const spot = { map: TRAMMEL, x: telescope.spot!.x };
    const pat = s.person(1, 'Pat', 10, 10);
    s.world.relocate(pat, { map: TRAMMEL, x: spot.x + 1, y: telescope.spot!.y, z: 0 });
    // Somewhere no constellation of late at night is.
    const late = astro()
      .constellations()
      .filter((one) => one.period === 'late');
    const empty = Array.from({ length: 25 }, (_, ra) => ra).find(
      (ra) => !late.some((one) => one.ra === ra && one.dec === 0),
    )!;
    astro().setTo(telescope, empty, 0);
    const pictures = SIGHTINGS.reduce((sum, one) => sum + one.art[1] - one.art[0] + 1, 0);
    assert.equal(pictures, 54);
    // The dice held at 0.19: a sighting (one time in five), and the eleventh of the fifty-four
    // pictures, which is the fourth of Felucca's eight after the comets' seven.
    const seen = atHour(22, spot, () => withLuck(0.19, () => astro().look(telescope, being(pat))));
    assert.deepEqual(seen, { what: 'sighting', art: 0x69f + 3, cliloc: 1158734 });
  });
});

describe('the books of lore', () => {
  test('a page of no story, or of a page its story has not, goes in no book', async () => {
    const { s, being } = await world();
    const pat = s.person(1, 'Pat', 10, 10);
    const book = being(pat).give('book of lore', 1)!;
    const page = being(pat).give('page of lore', 1)!;
    const put = (): void => {
      s.scripts.use(pat, s.world.items.get(page.serial)!);
      s.pick(pat, s.world.items.get(book.serial)!);
    };
    put();
    assert.equal(s.clilocs(pat).at(-1), 1159631, 'This page is not part of that story...');
    page.set('story', 'sherry the mouse');
    page.set('page', 9);
    put();
    assert.equal(s.clilocs(pat).at(-1), 1159631);
    assert.equal(page.exists, true);
    assert.equal(book.data['pages'], undefined);
    page.set('page', 3);
    put();
    assert.equal(page.exists, false, 'a page of the story goes in');
    assert.deepEqual(book.data['pages'], [3]);
  });
});
