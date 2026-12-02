import assert from 'node:assert/strict';
import { describe, mock, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import type { Astronomy } from '../scripts/game/features/astronomy/index.ts';
import { scene, withLuck } from './support/scene.ts';
import { buildMultiFiles } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

/**
 * Astronomy's windows as the client is sent them, beyond those its own test
 * shows (ej-astronomy.test.ts): the eyepiece turned and looked through (a
 * constellation's stars, a comet), the star chart unnamed and named, the
 * ledger's pages, and a telescope's Set Access. The constellations are made
 * with the dice held, and the game's hour held, so each window is the same
 * every run.
 */

recordWindows('ej-astronomy-windows');

const TRAMMEL = 1;
const GAME_MINUTE_MS = 5000;
const WORLD_START = Date.UTC(1997, 8, 1);
const EYEPIECE = 0x5000 + 0x7e60,
  LEDGER = 0x5000 + 0x7e62,
  ACCESS = 0x5000 + 0x7e65;
const at = (x: number, y: number, z = 0, map = TRAMMEL) => ({ map, x, y, z });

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

async function world(houses = false) {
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
  if (houses) {
    const { index, data } = buildMultiFiles();
    s.world.multis = MultiData.parse(index, data);
  }
  s.world.setEra('ej', { by: 'a test', backup: null });
  if (houses) s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  s.clock.advance(2000);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const astro = (): Astronomy => s.world.services.get('astronomy') as unknown as Astronomy;
  // The sky made again with the dice held: the same constellations every run.
  withLuck(0.3, () => astro().reset());
  const person = (serial: number, spot: ReturnType<typeof at>): Mobile => {
    const m = s.person(serial, `P${serial}`, 10, 10);
    s.world.relocate(m, spot);
    return m;
  };
  const tentThing = (kind: string): Thing =>
    engine
      .thingsNear(
        engine.creatures().find((one) => one.kind === 'willebrord')!,
        6,
      )
      .find((one) => one.kind === kind)!;
  /** Presses a button of someone's open window of a kind, by its number. */
  const press = (m: Mobile, kind: number, id: number): void => {
    const open = [...m.gumps].find(([, g]) => g.typeId === kind);
    assert.ok(open, `${m.name} has no window of kind ${kind.toString(16)} open`);
    s.answer(m, open[0], kind, id);
  };
  return { s, engine, being, astro, person, tentThing, press };
}

describe("astronomy's windows", () => {
  test('the eyepiece: a digit turned, a constellation seen, then a comet', async () => {
    const w = await world();
    const telescope = w.tentThing('personal telescope');
    const spot = { map: TRAMMEL, x: telescope.spot!.x };
    const p = w.person(1, at(telescope.spot!.x + 1, telescope.spot!.y));
    w.astro().setTo(telescope, 0, 0);
    atHour(22, spot, () => w.astro().useTelescope(telescope, w.being(p)));
    atHour(22, spot, () => withLuck(0, () => w.astro().useTelescope(telescope, w.being(p))));
    // The hours' ones turned up.
    atHour(22, spot, () => withLuck(0, () => w.press(p, EYEPIECE, 60002)));
    // Set to a constellation of late at night: View Coordinate shows its stars. Its button is
    // numbered 70000, as the game's, past 65535: a window's button numbers go to 2^31 - 1.
    const late = w
      .astro()
      .constellations()
      .find((one) => one.period === 'late')!;
    w.astro().setTo(telescope, late.ra, late.dec);
    atHour(22, spot, () => withLuck(0, () => w.press(p, EYEPIECE, 70000)));
    assert.ok(w.s.clilocs(p).includes(1158492));
    // Where none is, a comet.
    const empty = (() => {
      for (let ra = 0; ra <= 24; ra++)
        for (let dec = 0; dec <= 900; dec += 2)
          if (!w.astro().constellationAt('late', ra, dec)) return { ra, dec };
      return { ra: 0, dec: 0 };
    })();
    w.astro().setTo(telescope, empty.ra, empty.dec);
    atHour(22, spot, () => withLuck(0, () => w.press(p, EYEPIECE, 70000)));
    assert.equal(w.s.clilocs(p).at(-1), 1158514, 'a comet');
  });

  test('the star chart unnamed and named, and the ledger turned through its pages', async () => {
    const w = await world();
    const telescope = w.tentThing('personal telescope');
    const spot = { map: TRAMMEL, x: telescope.spot!.x };
    const willebrord = w.engine.creatures().find((one) => one.kind === 'willebrord')!;
    const p = w.person(1, at(telescope.spot!.x + 1, telescope.spot!.y));
    const giveTo = (thing: Thing): boolean =>
      (
        w.s.scripts as unknown as {
          systems: { given(giver: Mobile, receiver: Mobile, item: unknown): boolean };
        }
      ).systems.given(
        p,
        w.s.world.mobiles.get(willebrord.serial)!,
        w.s.world.items.get(thing.serial),
      );
    // Twenty-two discoveries of the middle of the night: a ledger of two pages.
    const middle = w
      .astro()
      .constellations()
      .filter((one) => one.period === 'middle')
      .slice(0, 22);
    middle.forEach((one, i) => {
      w.astro().setTo(telescope, one.ra, one.dec);
      const chart = w.being(p).give('star chart', 1)!;
      atHour(3, spot, () => w.astro().chart(chart, telescope, w.being(p)));
      if (i === 0) w.astro().readChart(chart, w.being(p));
      assert.equal(
        w.astro().name(chart, w.being(p), `Star of ${String.fromCharCode(65 + i)}`),
        true,
      );
      if (i === 0) atHour(3, spot, () => w.astro().readChart(chart, w.being(p)));
      atHour(3, spot, () => giveTo(chart));
    });
    assert.equal(w.astro().status().discovered, 22);
    w.astro().showLedger(w.tentThing('constellation ledger'), w.being(p));
    w.press(p, LEDGER, 3); // on
    w.press(p, LEDGER, 2); // back
    w.press(p, LEDGER, 4); // last
    w.press(p, LEDGER, 1); // first
  });

  test("a telescope locked down in a house: its Set Access, for the house's co-owners", async () => {
    const w = await world(true);
    const owner = w.s.person(1, 'Owner', 40, 46);
    const placer = w.being(owner).give('stone-and-plaster house deed', 1)!;
    w.s.scripts.use(owner, w.s.world.items.get(placer.serial)!);
    w.s.pick(owner, { x: 40, y: 44 });
    assert.ok([...w.s.world.houses.values()][0], 'the house stands');
    w.s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    const telescope = w.being(owner).give('personal telescope', 1)!;
    w.s.world.items.move(w.s.world.items.get(telescope.serial)!, {
      kind: 'world',
      map: 0,
      x: 41,
      y: 40,
      z: 0,
    });
    w.s.scripts.heard(owner, 'I wish to lock this down');
    w.s.pick(owner, w.s.world.items.get(telescope.serial)!);
    assert.equal(w.s.clilocs(owner).at(-1), 501721, 'Locked down!');
    const menu = w.astro().thingMenu(w.being(owner), telescope);
    assert.deepEqual(
      menu.map((one) => one.cliloc),
      [6203],
    );
    menu[0]!.run();
    w.press(owner, ACCESS, 5); // Anyone
    assert.equal(w.s.clilocs(owner).at(-1), 1061280, 'New access level set.');
    w.astro().thingMenu(w.being(owner), telescope)[0]!.run();
  });
});
