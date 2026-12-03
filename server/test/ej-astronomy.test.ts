import assert from 'node:assert/strict';
import { describe, mock, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import {
  CONSTELLATIONS,
  DEC_MAX,
  PERIODS,
  RA_MAX,
  STUDY_NAMES,
  TENT_AT,
  makeConstellations,
  periodAt,
  type Period,
} from '../scripts/game/features/astronomy/_data.ts';
import type { AnniversaryGifts } from '../scripts/game/features/anniversary-gifts/index.ts';
import type { Astronomy } from '../scripts/game/features/astronomy/index.ts';
import type { SeasonalEvents } from '../scripts/game/features/seasonal-events/index.ts';
import { scene, withLuck } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('ej-astronomy');

/**
 * Endless Journey's part 6: astronomy (Publish 101), and the 21st
 * anniversary's gift. The constellations and the night's periods, the
 * telescope and what it shows, the star chart charted and named, Willebrord
 * and his tent, the ledger, the orrery, and the gift's token. Time of day is
 * the game's, pinned by holding the world's clock still.
 */

const TRAMMEL = 1;
const GAME_MINUTE_MS = 5000;
const WORLD_START = Date.UTC(1997, 8, 1);
const at = (x: number, y: number, z = 0, map = TRAMMEL) => ({ map, x, y, z });

/** A moment when the game's hour at a spot is so. */
function hourAt(hour: number, map: number, x: number): number {
  const offset = map * 320 + Math.floor(x / 16);
  const minutes = (((hour * 60 - offset) % 1440) + 1440) % 1440;
  return WORLD_START + minutes * GAME_MINUTE_MS + 1;
}
/** Runs with the game's hour at a spot held at so. */
function atHour<T>(hour: number, spot: { map: number; x: number }, run: () => T): T {
  const held = mock.method(Date, 'now', () => hourAt(hour, spot.map, spot.x));
  try {
    return run();
  } finally {
    held.mock.restore();
  }
}
const HOUR_OF: Readonly<Record<Period, number>> = {
  evening: 18,
  late: 22,
  midnight: 0,
  middle: 3,
};

async function world(era: EraKey = 'ej') {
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
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) =>
      /astronom|willebrord|anniversary|star chart/i.test(String(one.where)),
    ),
    [],
  );
  s.clock.advance(2000);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const astro = (): Astronomy => service<Astronomy>('astronomy');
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
  const giveTo = (m: Mobile, to: Being, thing: Thing): boolean =>
    (
      s.scripts as unknown as {
        systems: { given(giver: Mobile, receiver: Mobile, item: unknown): boolean };
      }
    ).systems.given(m, s.world.mobiles.get(to.serial)!, s.world.items.get(thing.serial));
  const use = (m: Mobile, thing: Thing): void =>
    void s.scripts.use(m, s.world.items.get(thing.serial)!);
  return { s, engine, being, service, astro, person, tentThing, giveTo, use };
}

describe('astronomy: the constellations and the night', () => {
  test('a thousand constellations, a quarter to each period, each at a place of its own a telescope can be set to', () => {
    const made = makeConstellations([], CONSTELLATIONS);
    assert.equal(made.length, 1000);
    for (const period of PERIODS)
      assert.equal(made.filter((one) => one.period === period).length, 250, period);
    const places = new Set(made.map((one) => `${one.period} ${one.ra} ${one.dec}`));
    assert.equal(places.size, 1000);
    for (const one of made) {
      assert.ok(one.ra >= 0 && one.ra <= RA_MAX);
      assert.ok(one.dec >= 0 && one.dec <= DEC_MAX && one.dec % 2 === 0, 'by fifths, to ninety');
      assert.ok(one.stars.length >= 4 && one.stars.length <= 7);
    }
    assert.equal(new Set(made.map((one) => one.id)).size, 1000);
    // Fewer kept: made up to the thousand again, the kept as they were.
    const again = makeConstellations(made.slice(0, 10), CONSTELLATIONS);
    assert.equal(again.length, 1000);
    assert.deepEqual(again.slice(0, 10), made.slice(0, 10));
  });

  test('the making ends whatever the dice: the same roll every time still finds a free place', () => {
    for (const roll of [0, 0.5, 0.999]) {
      const made = makeConstellations([], CONSTELLATIONS, () => roll);
      assert.equal(made.length, 1000, String(roll));
      assert.equal(new Set(made.map((one) => `${one.period} ${one.ra} ${one.dec}`)).size, 1000);
    }
  });

  test("the night's periods: 5 to 8 pm, 9 to 11 pm, midnight's hour and 1 to 4 am; none by day", () => {
    const by = Array.from({ length: 24 }, (_, hour) => periodAt(hour) ?? 'day');
    assert.deepEqual(by, [
      'midnight',
      'middle',
      'middle',
      'middle',
      'middle',
      ...Array(12).fill('day'),
      'evening',
      'evening',
      'evening',
      'evening',
      'late',
      'late',
      'late',
    ]);
  });

  test("from Endless Journey the shard has its thousand, and Willebrord's tent stands by the Moonglow Telescope", async () => {
    const w = await world();
    const status = w.astro().status();
    assert.equal(status.constellations, 1000);
    assert.equal(status.discovered, 0);
    assert.equal(status.placed, true);
    assert.equal(status.tentMap, TRAMMEL);
    w.s.clock.advance(2000);
    const willebrord = w.engine.creatures().find((one) => one.kind === 'willebrord');
    assert.ok(willebrord, 'Willebrord stands');
    assert.equal(willebrord.map, TRAMMEL);
    assert.equal(willebrord.data['cantWalk'], true);
    for (const kind of [
      'personal telescope',
      'brass orrery',
      'constellation ledger',
      'primer on britannian astronomy',
    ])
      assert.ok(w.tentThing(kind), kind);
    assert.equal(w.tentThing('personal telescope').data['public'], true);
    assert.ok(
      w.engine
        .thingsNear(willebrord, 6)
        .some((one) => one.graphic === 0x369 && one.hue === 2721 && one.spot?.x === TENT_AT.x - 1),
      'the tent',
    );
    // Taken away and placed again by staff; and nothing at all before Endless Journey.
    assert.match(String(w.astro().staff('remove')), /Took the tent away/);
    assert.equal(w.astro().status().placed, false);
    // It stays away: the minute's look over the world does not set it up again.
    w.s.clock.advance(61_000);
    assert.equal(w.astro().status().placed, false, 'not set up again of itself');
    assert.equal(w.astro().status().removed, true);
    assert.match(String(w.astro().staff('place')), /Placed/);
    assert.equal(w.astro().status().removed, false);
    const before = await world('tol');
    assert.equal(before.service<Astronomy | undefined>('astronomy'), undefined);
  });
});

describe('astronomy: the telescope', () => {
  test('locked down to be used, calibrating first, and showing the night sky: a constellation, something else, or empty space', async () => {
    const w = await world();
    const telescope = w.tentThing('personal telescope');
    const spot = { map: TRAMMEL, x: telescope.spot!.x };
    const p = w.person(1, at(telescope.spot!.x + 1, telescope.spot!.y));
    // One in the pack is no use.
    const own = w.being(p).give('personal telescope', 1)!;
    w.astro().useTelescope(own, w.being(p));
    assert.equal(w.s.clilocs(p).at(-1), 1114298);
    // The tent's: calibrating the first time, then the eyepiece.
    atHour(22, spot, () => w.astro().useTelescope(telescope, w.being(p)));
    assert.equal(w.s.clilocs(p).at(-1), 1158643);
    // The eyepiece's picture is a roll: pinned, so its window is the same each run.
    atHour(22, spot, () => withLuck(0, () => w.astro().useTelescope(telescope, w.being(p))));
    assert.ok([...p.gumps.values()].length > 0, 'the eyepiece');
    // A constellation of late at night, at its coordinates.
    const late = w
      .astro()
      .constellations()
      .find((one) => one.period === 'late')!;
    w.astro().setTo(telescope, late.ra, late.dec);
    const seen = atHour(22, spot, () => w.astro().look(telescope, w.being(p)));
    assert.equal(seen.what, 'constellation');
    assert.equal(seen.what === 'constellation' && seen.constellation.id, late.id);
    assert.ok(w.s.clilocs(p).includes(1158492));
    // The same coordinates in another period show none of it.
    const other = atHour(HOUR_OF.evening, spot, () =>
      withLuck(0.99, () => w.astro().look(telescope, w.being(p))),
    );
    if (!w.astro().constellationAt('evening', late.ra, late.dec))
      assert.equal(other.what, 'nothing');
    // Empty space, or one time in five something else.
    const empty = (() => {
      for (let ra = 0; ra <= 24; ra++)
        for (let dec = 0; dec <= 900; dec += 2)
          if (!w.astro().constellationAt('late', ra, dec)) return { ra, dec };
      return { ra: 0, dec: 0 };
    })();
    w.astro().setTo(telescope, empty.ra, empty.dec);
    assert.equal(
      atHour(22, spot, () => withLuck(0.99, () => w.astro().look(telescope, w.being(p)))).what,
      'nothing',
    );
    assert.equal(w.s.clilocs(p).at(-1), 1158491);
    const sighting = atHour(22, spot, () =>
      withLuck(0, () => w.astro().look(telescope, w.being(p))),
    );
    assert.equal(sighting.what, 'sighting');
    assert.equal(w.s.clilocs(p).at(-1), 1158514, 'a comet');
    // By day, nothing; past 24 or 90, invalid.
    assert.equal(atHour(12, spot, () => w.astro().look(telescope, w.being(p))).what, 'day');
    assert.equal(w.s.clilocs(p).at(-1), 1158513);
    w.astro().setTo(telescope, 25, 0);
    assert.equal(atHour(22, spot, () => w.astro().look(telescope, w.being(p))).what, 'invalid');
    assert.equal(w.s.clilocs(p).at(-1), 1158488);
    // Too far: nothing.
    w.s.world.relocate(p, at(telescope.spot!.x + 5, telescope.spot!.y));
    assert.equal(atHour(22, spot, () => w.astro().look(telescope, w.being(p))).what, 'far');
  });

  test("the eyepiece's digits each turn round by themselves", async () => {
    const w = await world();
    const telescope = w.tentThing('personal telescope');
    const a = w.astro();
    a.setTo(telescope, 0, 0);
    a.turn(telescope, 'ra tens', false);
    assert.deepEqual(a.settingOf(telescope), { ra: 20, dec: 0 });
    a.turn(telescope, 'ra ones', true);
    a.turn(telescope, 'ra tens', true);
    assert.deepEqual(a.settingOf(telescope), { ra: 1, dec: 0 });
    a.turn(telescope, 'ra ones', false);
    a.turn(telescope, 'ra ones', false);
    assert.deepEqual(a.settingOf(telescope), { ra: 9, dec: 0 });
    a.turn(telescope, 'dec tens', false);
    assert.deepEqual(a.settingOf(telescope), { ra: 9, dec: 900 });
    a.turn(telescope, 'dec fifths', false);
    assert.deepEqual(a.settingOf(telescope), { ra: 9, dec: 908 }, '90.8: past ninety');
    a.turn(telescope, 'dec fifths', true);
    a.turn(telescope, 'dec ones', true);
    assert.deepEqual(a.settingOf(telescope), { ra: 9, dec: 910 });
  });
});

describe('astronomy: the star chart, Willebrord and the ledger', () => {
  test('charted from a telescope, named, and handed to Willebrord: the discovery, the recipe and the title', async () => {
    const w = await world();
    const telescope = w.tentThing('personal telescope');
    const spot = { map: TRAMMEL, x: telescope.spot!.x };
    const willebrord = w.engine.creatures().find((one) => one.kind === 'willebrord')!;
    const p = w.person(1, at(telescope.spot!.x + 1, telescope.spot!.y));
    const target = w
      .astro()
      .constellations()
      .find((one) => one.period === 'middle')!;
    w.astro().setTo(telescope, target.ra, target.dec);
    // Made, it asks for the telescope; charted by night.
    const chart = w.being(p).give('star chart', 1)!;
    assert.equal(chart.hue, 2500);
    assert.equal(chart.data['cliloc'], 1158743);
    w.astro().charted(chart, w.being(p));
    assert.equal(w.s.clilocs(p).at(-1), 1158494);
    atHour(HOUR_OF.middle, spot, () => w.s.pick(p, w.s.world.items.get(telescope.serial)!));
    assert.equal(w.s.clilocs(p).at(-1), 1158496);
    assert.equal(chart.data['constellation'], target.id);
    assert.equal(chart.hue, 0);
    assert.equal(chart.data['cliloc'], 1158493);
    // By day there is nothing to chart.
    const blank = w.being(p).give('star chart', 1)!;
    atHour(12, spot, () => w.astro().chart(blank, telescope, w.being(p)));
    assert.equal(w.s.clilocs(p).at(-1), 1158495);
    assert.equal(blank.data['constellation'], undefined);
    // Willebrord: not a chart, an indecipherable one, an unnamed one.
    const apple = w.being(p).give(0x09d0, 1)!;
    assert.equal(w.giveTo(p, willebrord, apple), false);
    assert.equal(w.s.clilocs(p).at(-1), 1158529);
    w.giveTo(p, willebrord, blank);
    assert.equal(w.s.clilocs(p).at(-1), 1158742);
    w.giveTo(p, willebrord, chart);
    assert.equal(w.s.clilocs(p).at(-1), 1158751);
    // Named: not empty, not too long, nothing foul.
    assert.equal(w.astro().name(chart, w.being(p), ''), false);
    assert.equal(w.astro().name(chart, w.being(p), 'x'.repeat(37)), false);
    assert.equal(w.astro().name(chart, w.being(p), 'Shitstar'), false);
    assert.equal(w.s.clilocs(p).at(-1), 1158511);
    assert.equal(w.astro().name(chart, w.being(p), "Dupre's Shield"), true);
    assert.equal(w.s.clilocs(p).at(-1), 1158512);
    assert.deepEqual(w.astro().chartTooltip(chart), [
      { cliloc: 1158500, args: 'P1' },
      { cliloc: 1158501, args: "Dupre's Shield" },
    ]);
    // Handed in: discovered, in the ledger, the recipe and the title deed given; the chart kept.
    w.giveTo(p, willebrord, chart);
    const pack = w.being(p).pack!.contents();
    assert.ok(pack.some((one) => one.kind === 'recipe scroll' && one.data['recipe'] === 465));
    const deed = pack.find((one) => one.kind === 'astronomer title deed');
    assert.ok(deed);
    assert.ok(chart.exists);
    const status = w.astro().status();
    assert.equal(status.discovered, 1);
    assert.equal(status.discoveries[0]?.name, "Dupre's Shield");
    assert.equal(status.discoveries[0]?.byName, 'P1');
    assert.ok(w.s.events.some((one) => one.type === 'astronomy.discovered'));
    // Again: already discovered. Another constellation by the same name will not do.
    w.giveTo(p, willebrord, chart);
    assert.equal(w.astro().status().discovered, 1);
    const second = w
      .astro()
      .constellations()
      .find((one) => one.period === 'middle' && one.id !== target.id)!;
    w.astro().setTo(telescope, second.ra, second.dec);
    const another = w.being(p).give('star chart', 1)!;
    atHour(HOUR_OF.middle, spot, () => w.astro().chart(another, telescope, w.being(p)));
    assert.equal(
      w.astro().name(another, w.being(p), "dupre's shield"),
      false,
      'a discovery has it',
    );
    another.set('name', "Dupre's Shield");
    w.giveTo(p, willebrord, another);
    assert.equal(w.s.clilocs(p).at(-1), 1158764);
    // The title.
    w.use(p, deed);
    assert.ok(w.s.clilocs(p).includes(1155605));
    assert.ok((w.being(p).saved['rewardTitles'] as number[] | undefined)?.includes(1158523));
    // Staff forget it, and make the sky afresh.
    assert.match(String(w.astro().staff('forget', { id: target.id })), /Forgot/);
    assert.equal(w.astro().status().discovered, 0);
    assert.match(String(w.astro().staff('reset')), /1000 constellations/);
  });

  test('the ledger, the primer and Willebrord are read from within three tiles; the orrery turns on and off', async () => {
    const w = await world();
    const willebrord = w.engine.creatures().find((one) => one.kind === 'willebrord')!;
    const p = w.person(1, at(willebrord.x + 1, willebrord.y));
    const shown = (): number => p.gumps.size;
    const before = shown();
    w.astro().talk(willebrord, w.being(p));
    w.astro().showLedger(w.tentThing('constellation ledger'), w.being(p));
    w.astro().readPrimer(w.tentThing('primer on britannian astronomy'), w.being(p));
    assert.equal(shown(), before + 3);
    const orrery = w.tentThing('brass orrery');
    assert.equal(orrery.graphic, 0xa17c);
    w.s.world.relocate(p, at(orrery.spot!.x + 1, orrery.spot!.y));
    w.astro().toggleOrrery(orrery, w.being(p));
    assert.equal(w.s.world.items.get(orrery.serial)!.itemId, 0xa17b);
  });
});

describe('the 21st anniversary', () => {
  test('given from 1 September for 79 days, from Endless Journey: a bag with its token and card; the token gives an orrery, or a telescope with the primer', async () => {
    const w = await world();
    const event = w
      .service<SeasonalEvents>('seasonal-events')
      .list()
      .find((one) => one.key === 'anniversary-gifts:21')!;
    assert.equal(event.publish, 'Publish 101');
    assert.equal(event.since, 'ej');
    assert.deepEqual(event.season, { from: [9, 1], days: 79 });
    const gifts = w.service<AnniversaryGifts>('anniversary-gifts');
    const p = w.person(1, at(1000, 1000));
    assert.equal(gifts.give(w.being(p), 21), true);
    assert.ok(w.s.clilocs(p).includes(1158482));
    const bag = w
      .being(p)
      .pack!.contents()
      .find((one) => one.data['cliloc'] === 1158481)!;
    assert.ok(bag);
    assert.equal(bag.hue, 1151);
    const token = bag.contents().find((one) => one.kind === 'twenty-first anniversary gift token')!;
    assert.ok(token);
    assert.equal(token.hue, 2113);
    const card = bag.contents().find((one) => one.kind === 'anniversary card')!;
    assert.equal(card.data['line'], 1158486);
    token.putIn(w.being(p).pack!);
    const scope = withLuck(0.5, () => gifts.redeem(token, w.being(p), 'brass telescope'));
    assert.equal(scope?.kind, 'personal telescope');
    assert.ok(STUDY_NAMES.includes(String(scope?.data['study'])));
    const held = scope!.container!;
    assert.equal(held.hue, 2720);
    assert.ok(held.contents().some((one) => one.kind === 'primer on britannian astronomy'));
    assert.equal(token.exists, false);
    // The rare chance of one's own study.
    const second = w.being(p).give('twenty-first anniversary gift token', 1)!;
    const orrery = withLuck(0, () => gifts.redeem(second, w.being(p), 'brass orrery'));
    assert.equal(orrery?.kind, 'brass orrery');
    assert.equal(orrery?.data['study'], 'P1');
    // Before Endless Journey, none.
    const before = await world('tol');
    const q = before.person(2, at(1000, 1000));
    assert.equal(
      before.service<AnniversaryGifts>('anniversary-gifts').give(before.being(q), 21),
      false,
    );
  });
});
