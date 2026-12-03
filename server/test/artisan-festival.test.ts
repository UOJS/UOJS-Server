import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { Mobile } from '../src/world/mobile.ts';
import {
  DESIGNS,
  FESTIVAL_CITIES,
  TREE_POINTS,
  designOf,
  drawWinners,
  pickWeighted,
  progressLine,
  rewardPool,
} from '../scripts/game/features/artisan-festival/_data.ts';
import type { ArtisanFestival } from '../scripts/game/features/artisan-festival/index.ts';
import type { SeasonalEvents } from '../scripts/game/features/seasonal-events/index.ts';
import { atLeast } from '../src/world/eras.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';

/**
 * The Artisan Festival: Time of Legends' (Publish 95, with Publish 98.2's
 * changes) and Endless Journey's additions (Publishes 103, 107, 109, 111).
 */

const DAGGER = 0x0f52;
const YEW = FESTIVAL_CITIES.find((one) => one.city === 'yew')!;
const TRINSIC = FESTIVAL_CITIES.find((one) => one.city === 'trinsic')!;

interface Loyalty {
  setTreasury(city: string, gold: number): void;
  treasuryOf(city: string): number;
}

async function world(era: EraKey = 'tol', s: Scene = scene()) {
  const map = s.world.map(0);
  map.width = 6144;
  map.height = 4096;
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) => /artisan|festival|elf/i.test(String(one.where))),
    [],
  );
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const af = (): ArtisanFestival => service<ArtisanFestival>('artisan-festival');
  const loyalty = (): Loyalty => service<Loyalty>('city-loyalty');
  const being = (m: Mobile): Being => s.scripts.being(m);
  const elfMobile = (): Mobile => {
    const serial = af().status().round?.elf;
    assert.ok(serial, 'the elf stands');
    return s.world.mobiles.get(serial)!;
  };
  /** A player standing by the elf. */
  const player = (serial: number, karma = 0): Mobile => {
    const elf = elfMobile();
    const m = s.person(serial, `P${serial}`, elf.x + 1, elf.y);
    s.world.relocate(m, { map: elf.map, x: elf.x + 1, y: elf.y, z: elf.z });
    being(m).save('karma', karma);
    return m;
  };
  /** A smith's small order of daggers, full or not. */
  const deed = (m: Mobile, full = true): Thing => {
    const made = being(m).give('small bulk order', 1)!;
    made.set('order', {
      trade: 'Blacksmith',
      amount: 20,
      exceptional: true,
      entries: [{ type: 'Dagger', graphic: DAGGER, done: full ? 20 : 3 }],
    });
    return made;
  };
  const giveToElf = (m: Mobile, thing: Thing): void => {
    lift(s.world, m, thing.serial, 1);
    drop(s.world, m, thing.serial, 0, 0, 0, elfMobile().serial);
  };
  const tick = (): void => s.clock.advance(31_000);
  return { s, af, loyalty, being, elfMobile, player, deed, giveToElf, tick };
}

describe('the Artisan Festival, its numbers', () => {
  test('the raffle: all at the fifth stage, a tenth (one at least) below it, a quarter at the third, half at the fourth, drawn by points', () => {
    const points = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [String(i + 1), 10]));
    assert.equal(drawWinners(points, 5, () => 0.5).length, 20);
    assert.equal(drawWinners(points, 1, () => 0.5).length, 2);
    assert.equal(drawWinners(points, 3, () => 0.5).length, 5);
    assert.equal(drawWinners(points, 4, () => 0.5).length, 10);
    assert.deepEqual(
      drawWinners({ 7: 5 }, 1, () => 0.99),
      [7],
    );
    assert.deepEqual(
      drawWinners({}, 5, () => 0),
      [],
    );
    // Weighted: the one who gave nine in ten of the points is drawn by a roll under nine tenths.
    assert.deepEqual(
      drawWinners({ 1: 90, 2: 10 }, 1, () => 0.5),
      [1],
    );
    assert.deepEqual(
      drawWinners({ 1: 90, 2: 10 }, 1, () => 0.95),
      [2],
    );
    // None twice.
    const won = drawWinners(points, 4, () => 0);
    assert.equal(new Set(won).size, won.length);
  });

  test("the elf's words of how near the tree is (Publish 107)", () => {
    assert.equal(progressLine(0.1), 1159273);
    assert.equal(progressLine(0.3), 1159277);
    assert.equal(progressLine(0.6), 1159276);
    assert.equal(progressLine(0.8), 1159275);
    assert.equal(progressLine(0.95), 1159274);
  });

  test("the rewards of each era, Virtue's for karma of nought or more and Vice's below; newer the likelier from Endless Journey", () => {
    const tol = (era: EraKey) => atLeast('tol', era);
    const ej = (era: EraKey) => atLeast('ej', era);
    const tolPool = rewardPool(tol, 0);
    assert.ok(tolPool.every((one) => one.design.virtue && one.design.year <= 2017));
    assert.ok(tolPool.every((one) => one.weight === 1));
    assert.deepEqual([...new Set(tolPool.map((one) => one.design.type))].sort(), [
      'lantern',
      'painting',
      'pillow',
      'sculpture',
    ]);
    assert.equal(tolPool.length, 16);
    const vice = rewardPool(ej, -1);
    assert.ok(vice.every((one) => !one.design.virtue));
    assert.ok(vice.some((one) => one.design.type === 'stained glass window'));
    assert.ok(vice.some((one) => one.design.type === 'blanket'));
    assert.equal(vice.length, 40);
    assert.equal(vice.find((one) => one.design.year === 2021)!.weight, 6);
    assert.equal(vice.find((one) => one.design.year === 2016)!.weight, 1);
    // Every look is one design's only.
    const looks = DESIGNS.flatMap((one) => one.looks.flat());
    assert.equal(new Set(looks).size, looks.length);
    assert.equal(designOf(0xa5ef)?.design.type, 'blanket');
    assert.equal(
      pickWeighted(
        [
          { design: 'a', weight: 1 },
          { design: 'b', weight: 3 },
        ],
        0.3,
      ),
      'b',
    );
    assert.equal(
      pickWeighted(
        [
          { design: 'a', weight: 1 },
          { design: 'b', weight: 3 },
        ],
        0.1,
      ),
      'a',
    );
  });
});

describe('the Artisan Festival in Time of Legends', () => {
  test('it begins in Yew, taking its million from the treasury, passes over a city without one, and is cried', async () => {
    const w = await world('tol');
    w.loyalty().setTreasury('yew', 2_500_000);
    w.loyalty().setTreasury('trinsic', 1_000_000);
    const early = w.s.person(90, 'Early', 10, 10);
    w.s.scripts.setSetting('system:artisan-festival', 'running', 'on');
    w.tick();
    const round = w.af().status().round!;
    assert.equal(round.city, 'yew');
    assert.equal(round.treeStage, 1);
    assert.equal(w.loyalty().treasuryOf('yew'), 1_500_000, 'the million is taken');
    assert.ok(
      w.s.clilocs(early).includes(1157174),
      'The Artisan Festival has begun in the City of Yew!',
    );
    assert.ok(w.s.events.some((e) => e.type === 'artisan-festival.began'));
    const news = (
      w.s.world.services.get('town-criers') as unknown as {
        news(): { lines: string[] }[];
      }
    ).news();
    assert.ok(
      news.some((one) => one.lines[0] === 'The Artisan Festival has begun in the City of Yew!'),
    );
    const elf = w.elfMobile();
    assert.ok(Math.abs(elf.x - (YEW.x + 1)) <= 1 && Math.abs(elf.y - YEW.y) <= 1);
    // Staff go on: Vesper has no gold and is passed over; Trinsic's million is taken.
    assert.match(String(w.af().staff('next')), /Yew to Trinsic/);
    assert.equal(w.af().status().round!.city, 'trinsic');
    assert.equal(w.loyalty().treasuryOf('trinsic'), 0);
    assert.ok(
      w.s.events.some((e) => e.type === 'artisan-festival.unfunded' && e.data['city'] === 'vesper'),
    );
    assert.equal(w.af().status().history.at(-1)!.city, 'yew');
    const r = w.af().status().round!;
    assert.equal(r.x, TRINSIC.x);
    // None left with the gold: the round ends, and its things go.
    assert.match(String(w.af().staff('next')), /round is over/);
    assert.equal(w.af().status().round!.done, true);
    assert.equal(w.af().status().round!.elf, null);
  });

  test('no city has the gold: it does not begin; with the setting at nought it needs none', async () => {
    const w = await world('tol');
    w.s.scripts.setSetting('system:artisan-festival', 'running', 'on');
    w.tick();
    assert.equal(w.af().status().round!.done, true);
    assert.equal(w.af().status().round!.city, null);
    assert.deepEqual(w.af().staff('start'), { error: "No city's treasury can fund the festival." });
    w.s.scripts.setSetting('system:artisan-festival', 'cityGold', 0);
    assert.match(String(w.af().staff('start')), /begun in Yew/);
  });

  test('bulk orders given to the elf: thanked, worth their banked value, grow the tree; an unfinished one refused', async () => {
    const w = await world('tol');
    w.s.scripts.setSetting('system:artisan-festival', 'cityGold', 0);
    w.s.scripts.setSetting('system:artisan-festival', 'running', 'on');
    w.tick();
    const p = w.player(10);
    const half = w.deed(p, false);
    w.giveToElf(p, half);
    assert.equal(w.s.clilocs(p).at(-1), 1045131, 'You have not completed the order yet.');
    assert.ok(w.s.world.items.get(half.serial), 'kept');
    const full = w.deed(p);
    const banked = (
      w.s.world.services.get('bulk-orders') as unknown as {
        worthOf(o: unknown): { banked: number };
        orderOf(t: Thing): unknown;
      }
    ).worthOf(
      (w.s.world.services.get('bulk-orders') as unknown as { orderOf(t: Thing): unknown }).orderOf(
        full,
      ),
    ).banked;
    assert.ok(banked > 0);
    w.giveToElf(p, full);
    assert.equal(w.s.world.items.get(full.serial), undefined, 'the deed is taken');
    assert.ok(w.s.clilocs(p).includes(1157204), 'Ho! Ho! Thank ye ~1_PLAYER~');
    assert.ok(!w.s.clilocs(p).includes(1045130), 'not "for some other shopkeeper"');
    assert.equal(w.af().status().round!.points, banked);
    // Time of Legends' elf says nothing of how near the tree is.
    w.s.clock.advance(100);
    assert.ok(!w.s.clilocs(p).some((n) => n >= 1159273 && n <= 1159277));
    // Enough orders grow it.
    let given = 0;
    while (w.af().status().round!.treeStage === 1 && given++ < 500) w.giveToElf(p, w.deed(p));
    assert.equal(w.af().status().round!.treeStage, 2);
    assert.ok(w.af().status().round!.points >= TREE_POINTS[0]);
    assert.ok(w.s.clilocs(p).includes(1157164), '~1_PLAYER~ has advanced the Artisan Festival');
    assert.ok(w.s.events.some((e) => e.type === 'artisan-festival.grew'));
    // Staff grow it to its fifth: its star stands.
    for (let i = 0; i < 3; i++) w.af().staff('grow');
    assert.equal(w.af().status().round!.treeStage, 5);
    assert.ok(
      [...w.s.world.items.all()].some((one) => one.itemId === 0x9e97),
      'the star',
    );
  });

  test("Santa's Gift Bag: the winners' Special Gifts, once each; Virtue's or Vice's by karma; the rest thanked", async () => {
    const w = await world('tol');
    w.s.scripts.setSetting('system:artisan-festival', 'cityGold', 0);
    w.s.scripts.setSetting('system:artisan-festival', 'running', 'on');
    w.tick();
    const good = w.player(10, 500);
    const bad = w.player(11, -500);
    const idle = w.player(12);
    w.giveToElf(good, w.deed(good));
    w.giveToElf(bad, w.deed(bad));
    for (let i = 0; i < 4; i++) w.af().staff('grow');
    // Orders are not taken while the gifts are given.
    assert.match(String(w.af().staff('claim')), /2 winners/);
    const late = w.deed(good);
    w.giveToElf(good, late);
    assert.ok(w.s.world.items.get(late.serial), 'given back');
    const bagSerial = w.af().status().round!.bag!;
    const bag = w.s.scripts.thing(w.s.world.items.get(bagSerial)!);
    const at = bag.spot!;
    for (const m of [good, bad, idle])
      w.s.world.relocate(m, { map: m.map, x: at.x, y: at.y + 1, z: m.z });
    w.af().claim(bag, w.being(good));
    assert.equal(w.s.clilocs(good).at(-1), 1073621);
    const gift = w
      .being(good)
      .pack!.contents()
      .find((one) => one.kind === 'artisan festival special gift')!;
    assert.ok(gift);
    const reward = gift.contents()[0]!;
    assert.equal(reward.data['artisanFestivalReward'], true);
    assert.equal(designOf(reward.graphic)!.design.virtue, true);
    assert.ok(designOf(reward.graphic)!.design.year <= 2017);
    w.af().claim(bag, w.being(good));
    assert.equal(w.s.clilocs(good).at(-1), 1157282, 'already claimed');
    w.af().claim(bag, w.being(bad));
    const vice = w
      .being(bad)
      .pack!.contents()
      .find((one) => one.kind === 'artisan festival special gift')!;
    assert.equal(designOf(vice.contents()[0]!.graphic)!.design.virtue, false);
    w.af().claim(bag, w.being(idle));
    assert.equal(w.s.clilocs(idle).at(-1), 1157281, 'did not qualify');
    assert.equal(
      w
        .af()
        .status()
        .round!.winners.filter((one) => one.claimed).length,
      2,
    );
    // The presents lie about the tree.
    assert.ok(
      [...w.s.world.items.all()].filter((one) => one.itemId >= 0x46a2 && one.itemId <= 0x46a7)
        .length > 0,
    );
  });

  test('the raffle below the fifth stage draws a share; the season settings and the seasonal events list', async () => {
    const w = await world('tol');
    w.s.scripts.setSetting('system:artisan-festival', 'cityGold', 0);
    w.s.scripts.setSetting('system:artisan-festival', 'running', 'on');
    w.tick();
    for (let i = 0; i < 12; i++) {
      const p = w.player(20 + i);
      w.giveToElf(p, w.deed(p));
    }
    withLuck(0.3, () => w.af().staff('claim'));
    assert.equal(w.af().status().round!.winners.length, 1, 'a tenth of twelve, one at least');
    assert.equal(w.af().status().season.days, 31);
    assert.equal(w.af().status().season.starts, '12-01');
    const listed = (w.s.world.services.get('seasonal-events') as unknown as SeasonalEvents)
      .list()
      .find((one) => one.key === 'artisan-festival');
    assert.ok(listed);
    assert.equal(listed.running, true);
    assert.equal(
      w.af().staff('stop'),
      'The Artisan Festival is ended, its tree and elf taken away.',
    );
    assert.equal(w.af().status().round!.elf, null);
  });

  test('by the clock: the gifts after the three days, the next city after the seventeen hours; the elf stands again if gone', async () => {
    const w = await world('tol');
    w.s.scripts.setSetting('system:artisan-festival', 'cityGold', 0);
    w.s.scripts.setSetting('system:artisan-festival', 'running', 'on');
    w.tick();
    const r = w.af().status().round!;
    assert.equal(
      Date.parse(r.claimEnds!) - Date.parse(r.festivalEnds!),
      17 * 3_600_000,
      'seventeen hours of gifts',
    );
    const kept = (): Record<string, number | boolean> =>
      w.s.world.scriptData.get('artisan-festival')!.get('round') as Record<
        string,
        number | boolean
      >;
    const set = (key: string, value: number): void =>
      w.s.world.setScriptData('artisan-festival', 'round', { ...kept(), [key]: value });
    set('festivalEnds', 0);
    w.tick();
    assert.equal(w.af().status().round!.claiming, true);
    assert.ok(w.af().status().round!.bag);
    set('claimEnds', 0);
    w.tick();
    assert.equal(w.af().status().round!.city, 'vesper');
    assert.equal(w.af().status().round!.claiming, false);
    w.s.world.remove(w.s.world.mobiles.get(w.af().status().round!.elf!)!);
    w.tick();
    assert.ok(w.af().status().round!.elf, 'the elf stands again');
  });

  test('in season: a round each season, kept by when the season began; none again in the same season, the next year another', async () => {
    const real = Date.now;
    try {
      Date.now = () => Date.UTC(2026, 11, 2, 12);
      const w = await world('tol');
      w.s.scripts.setSetting('system:artisan-festival', 'cityGold', 0);
      w.s.scripts.setSetting('system:artisan-festival', 'running', 'in season');
      w.tick();
      const round = (): { season: number | null; done: boolean } =>
        w.s.world.scriptData.get('artisan-festival')!.get('round') as {
          season: number | null;
          done: boolean;
        };
      assert.equal(
        round().season,
        Date.UTC(2026, 11, 1),
        'its season began on the first of December',
      );
      assert.equal(w.af().status().round!.city, 'yew');
      w.af().staff('stop');
      w.tick();
      assert.equal(round().done, true, 'not begun again in the same season');
      Date.now = () => Date.UTC(2027, 0, 5);
      w.tick();
      Date.now = () => Date.UTC(2027, 11, 3);
      w.tick();
      assert.equal(round().season, Date.UTC(2027, 11, 1));
      assert.equal(round().done, false, "the next year's");
    } finally {
      Date.now = real;
    }
  });

  test('no city is begun that could not finish before the season ends; one under way as it ends has its days and its gift bag', async () => {
    const real = Date.now;
    try {
      // Three and a half days left of Time of Legends' 31: not enough for three days and seventeen hours.
      Date.now = () => Date.UTC(2026, 11, 28, 12);
      const late = await world('tol');
      late.loyalty().setTreasury('yew', 1_000_000);
      late.s.scripts.setSetting('system:artisan-festival', 'running', 'in season');
      late.tick();
      const lateRound = late.s.world.scriptData.get('artisan-festival')!.get('round') as {
        done: boolean;
        city: string | null;
      };
      assert.equal(lateRound.done, true, 'the round is over');
      assert.equal(lateRound.city, null, 'no city begun');
      assert.equal(late.loyalty().treasuryOf('yew'), 1_000_000, 'its treasury not spent');
      // Four and a half days left: Yew begins, and has its days though the season ends.
      Date.now = () => Date.UTC(2026, 11, 27, 12);
      const w = await world('tol');
      w.s.scripts.setSetting('system:artisan-festival', 'cityGold', 0);
      w.s.scripts.setSetting('system:artisan-festival', 'running', 'in season');
      w.tick();
      assert.equal(w.af().status().round!.city, 'yew');
      const kept = (): Record<string, unknown> =>
        w.s.world.scriptData.get('artisan-festival')!.get('round') as Record<string, unknown>;
      const set = (key: string, value: number): void =>
        w.s.world.setScriptData('artisan-festival', 'round', { ...kept(), [key]: value });
      // The season over (by the scheduler's clock), the city's festival still runs...
      Date.now = () => Date.UTC(2027, 0, 1, 6);
      w.tick();
      assert.equal(w.af().status().round!.city, 'yew', 'still under way');
      // ...and its gift bag stands after the three days, the raffle drawn.
      set('festivalEnds', 0);
      w.tick();
      assert.equal(w.af().status().round!.claiming, true);
      assert.ok(w.af().status().round!.bag);
      // Its seventeen hours over: the festival ends, and no other city begins.
      set('claimEnds', 0);
      w.tick();
      assert.equal(kept()['done'], true);
      assert.equal(w.af().status().round!.city, null);
    } finally {
      Date.now = real;
    }
  });

  test('a world before Time of Legends has none', async () => {
    const w = await world('hs');
    assert.equal(w.s.world.services.get('artisan-festival'), undefined);
  });
});

describe("the Artisan Festival's Endless Journey additions", () => {
  test('its season to 5 January; the elf says how near the tree is (Publish 107)', async () => {
    const w = await world('ej');
    assert.equal(w.af().status().season.days, 36);
    w.s.scripts.setSetting('system:artisan-festival', 'cityGold', 0);
    w.s.scripts.setSetting('system:artisan-festival', 'running', 'on');
    w.tick();
    const p = w.player(10);
    w.giveToElf(p, w.deed(p));
    w.s.clock.advance(100);
    assert.ok(
      w.s.clilocs(p).includes(1159273),
      'There is quite a ways to go before the tree will grow!',
    );
    assert.equal(w.af().greeting(), 1157284, "the Town Cryer's greeting");
  });

  test('the windows and blankets of 2020 and 2021; a blanket folds, a lantern lights, a pillow turns', async () => {
    const w = await world('ej');
    const p = w.s.person(10, 'P10', 10, 10);
    const pack = w.being(p).pack!;
    const blanket = withLuck(0, () => w.af().makeReward(pack, 0, 'blanket'))!;
    assert.equal(blanket.kind, 'artisan festival blanket');
    const folded = blanket.graphic;
    w.af().useReward(blanket, w.being(p));
    assert.equal(blanket.graphic, designOf(folded)!.design.looks[0]![1]);
    w.af().useReward(blanket, w.being(p));
    assert.equal(blanket.graphic, folded);
    const lantern = withLuck(0, () => w.af().makeReward(pack, 0, 'lantern'))!;
    const unlit = lantern.graphic;
    w.af().useReward(lantern, w.being(p));
    assert.equal(lantern.graphic, designOf(unlit)!.design.looks[0]![1], 'lit');
    const turn = w.af().thingMenu(w.being(p), lantern);
    assert.equal(turn[0]?.cliloc, 1151586);
    turn[0]!.run();
    assert.equal(lantern.graphic, designOf(unlit)!.design.looks[1]![1], 'turned, still lit');
    const pillow = withLuck(0.99, () => w.af().makeReward(pack, -10, 'pillow'))!;
    assert.equal(designOf(pillow.graphic)!.design.virtue, false);
    assert.equal(
      designOf(pillow.graphic)!.design.year,
      2019,
      'the newest is likeliest at the end of the roll',
    );
    const was = pillow.graphic;
    w.af().thingMenu(w.being(p), pillow)[0]!.run();
    assert.notEqual(pillow.graphic, was);
    assert.equal(w.af().thingMenu(w.being(p), blanket).length, 0, 'a blanket does not turn');
    const window = withLuck(0.99, () => w.af().makeReward(pack, 0, 'stained glass window'))!;
    assert.equal(designOf(window.graphic)!.design.year, 2021);
  });
});

describe('the Artisan Festival over a restart', () => {
  test('the elf is still by the tree, the same one and only one; a new creature never takes his serial', async () => {
    const w = await world('tol');
    w.loyalty().setTreasury('yew', 2_500_000);
    w.s.scripts.setSetting('system:artisan-festival', 'running', 'on');
    w.tick();
    const before = w.elfMobile();
    const tree = w.af().status().round!;
    assert.equal(tree.city, 'yew');

    const again = w.s.restart();
    const after = await world('tol', again);
    after.s.scripts.setSetting('system:artisan-festival', 'running', 'on');
    const kept = after.s.world.mobiles.get(before.serial);
    assert.equal(kept?.npc?.kind, 'festivalelf', 'the elf is kept');
    const made = after.s.scripts.engine.makeCreature(
      'nightmare',
      { map: 0, x: 30, y: 30, z: 0 },
      0,
    );
    assert.ok(made && made.serial > before.serial, 'a new creature has a serial of its own');
    after.tick();
    after.tick();
    const elf = after.elfMobile();
    assert.equal(elf.serial, before.serial, 'the same elf');
    assert.ok(Math.abs(elf.x - before.x) <= 5 && Math.abs(elf.y - before.y) <= 5, 'by the tree');
    const elves = [...after.s.world.mobiles.values()].filter((m) => m.npc?.kind === 'festivalelf');
    assert.equal(elves.length, 1, 'no second elf');
    assert.equal(after.af().status().round!.city, 'yew', 'the festival is where it was');
  });
});
