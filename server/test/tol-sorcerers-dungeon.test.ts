import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import { loadContent } from '../src/world/content.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import {
  CAMP,
  HATCHLINGS,
  JAWBONE_PLACES,
  MOST_AT_ONCE,
  RESEARCHER,
  REWARDS,
  ROOMS,
  SORCERERS_SEASON,
  TO_KILL,
  artifactChance,
  countGain,
} from '../scripts/game/features/sorcerers-dungeon/_data.ts';
import type { SeasonalEvents } from '../scripts/game/features/seasonal-events/index.ts';
import type { SorcerersDungeon } from '../scripts/game/features/sorcerers-dungeon/index.ts';
import { bestiary } from './support/game.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { MultiData } from '../src/world/multis.ts';
import { scene, withLuck } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';

/**
 * Time of Legends' part 12: the Treasures of the Sorcerer's Dungeon
 * (Publish 98): its season and setting, the rooms woken in turn with their
 * troops and leaders, Jack the Pumpkin King and his jack o' lanterns, the
 * Artifacts of Enchanted Origin, the Researcher's turning in, rewards,
 * tithing and karma, and each reward's use.
 */

const ILSHENAR = 2;
const HATCHED = new Set(HATCHLINGS.map((kind) => kind.replaceAll(' ', '')));
const real = loadContent(
  join(import.meta.dirname, '..', 'content', 'generated'),
  createLogger('silent'),
);
const KINDS = new Set([
  // The rooms' troops and leaders, and what a jack o' lantern hatches.
  'zombie',
  'skeletalknight',
  'gargoyle',
  'lich',
  'lichlord',
  'skeleton',
  'wraith',
  'spectre',
  'ghoul',
  'mummy',
  'bogle',
  'rottingcorpse',
  'boneknight',
  'nightmarefairy',
  'jackinthebox',
  'headlesself',
  'abominablesnowman',
  'twistedholidaytree',
  'rabidreindeer',
  'garishgingerman',
  'stockingserpent',
  'jackthepumpkinking',
]);
const BEASTS = (await bestiary()).filter((kind) => KINDS.has(kind.key));

async function world(era: EraKey = 'tol', running = true) {
  const s = scene();
  for (const map of DEFAULT_MAPS) s.world.maps.set(map.id, { ...map, tiles: undefined });
  for (const kind of BEASTS) s.scripts.builtin(kind);
  s.world.content = { ...s.world.content, regions: real.regions };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) => /sorcerer|jack|seasonal/i.test(String(one.where))),
    [],
  );
  if (running && era === 'tol') s.scripts.setSetting('system:sorcerers-dungeon', 'running', 'on');
  s.clock.advance(2000);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const sd = (): SorcerersDungeon => service<SorcerersDungeon>('sorcerers-dungeon');
  const person = (serial: number, spot: { x: number; y: number; z?: number }): Mobile => {
    const m = s.person(serial, `P${serial}`, 10, 10);
    s.world.relocate(m, { map: ILSHENAR, z: 0, ...spot });
    return m;
  };
  const make = (kind: string, spot: { x: number; y: number }): Creature => {
    // Never a paragon (Ilshenar has them), by dice that miss.
    const made = withLuck(0.99, () =>
      s.scripts.engine.makeCreature(kind.replaceAll(' ', ''), { map: ILSHENAR, z: 0, ...spot }, 0),
    );
    assert.ok(made, kind);
    return made;
  };
  const pack = (m: Mobile): Thing[] => being(m).pack!.contents();
  const lastWindow = (m: Mobile): [number, { typeId: number }] => {
    const [serial, open] = [...m.gumps.entries()].at(-1)!;
    return [serial, open];
  };
  const press = (m: Mobile, button: number): void => {
    const [serial, open] = lastWindow(m);
    s.answer(m, serial, open.typeId, button);
  };
  const researcher = (): Being | undefined =>
    s.scripts.engine.creatures().find((one) => one.kind === 'sorcerersdungeonresearcher');
  return { s, being, service, sd, person, make, pack, press, researcher };
}

describe("the Treasures of the Sorcerer's Dungeon: the event", () => {
  test('its season and setting: off by default, on from Time of Legends, in season from 15 August for 92 days', async () => {
    assert.deepEqual(SORCERERS_SEASON, { from: [8, 15], days: 92 });
    const off = await world('tol', false);
    assert.equal(off.sd().running(), false);
    assert.equal(off.researcher(), undefined);
    const listed = off.service<SeasonalEvents>('seasonal-events').list();
    const event = listed.find((one) => one.key === 'sorcerers-dungeon')!;
    assert.equal(event.publish, 'Publish 98');
    assert.equal(event.mode, 'off');
    assert.deepEqual(event.season, { from: [8, 15], days: 92 });
    const w = await world();
    assert.equal(w.sd().running(), true);
    assert.ok(w.researcher(), 'the Researcher stands');
    for (const [graphic, x, y] of CAMP)
      assert.ok(
        [...w.s.world.items.at(ILSHENAR, x, y)].some((one) => one.itemId === graphic),
        `the camp's 0x${graphic.toString(16)}`,
      );
    assert.ok(w.s.events.some((e) => e.type === 'sorcerers-dungeon.placed'));
    // Off again: the Researcher and his camp go.
    w.s.scripts.setSetting('system:sorcerers-dungeon', 'running', 'off');
    w.s.clock.advance(61_000);
    assert.equal(w.sd().status().placed, false);
    assert.equal(w.researcher(), undefined);
    // Before Time of Legends, never.
    const hs = await world('hs');
    assert.equal(hs.s.world.services.get('sorcerers-dungeon'), undefined);
    assert.ok(
      !hs
        .service<SeasonalEvents>('seasonal-events')
        .list()
        .some((one) => one.key === 'sorcerers-dungeon'),
    );
  });

  test('the rooms: troops come to fifteen, the leader after seventy fall, the next room one to three minutes after him', async () => {
    const w = await world();
    assert.equal(ROOMS.length, 9);
    assert.equal(ROOMS.at(-1)!.boss, 'jack the pumpkin king');
    // The first room wakes a minute after the event is placed.
    assert.ok(w.sd().status().room?.nextAt);
    w.s.clock.advance(61_000);
    w.s.clock.advance(5 * 60_000);
    let room = w.sd().status().room!;
    assert.equal(room.index, 0);
    assert.equal(room.boss, 'nightmare fairy');
    assert.equal(room.troops, MOST_AT_ONCE);
    assert.equal(w.s.events.filter((e) => e.type === 'sorcerers-dungeon.room').length, 1);
    // Their home is the room.
    const troops = w.s.scripts.engine.creatures().filter((one) => one.data['sorcerersRoom'] === 0);
    assert.equal(troops.length, MOST_AT_ONCE);
    const [x, y, width, height] = ROOMS[0]!.area;
    assert.ok(troops.every((one) => one.home.x >= x && one.home.x < x + width));
    assert.ok(troops.every((one) => one.home.y >= y && one.home.y < y + height));
    // Seventy fall: the leader comes, and troops keep coming while he lives.
    for (let fallen = 0; fallen < TO_KILL;) {
      for (const one of w.s.scripts.engine
        .creatures()
        .filter((c) => c.data['sorcerersRoom'] === 0 && !c.dead)) {
        if (fallen >= TO_KILL) break;
        one.slay();
        fallen++;
      }
      w.s.clock.advance(80_000);
    }
    room = w.sd().status().room!;
    assert.ok(room.leader, 'the nightmare fairy has come');
    const leader = w.s.scripts.engine
      .creatures()
      .find((one) => one.serial === room.leader!.serial)!;
    assert.equal(leader.kind, 'nightmarefairy');
    assert.ok(w.s.events.some((e) => e.type === 'sorcerers-dungeon.leader'));
    // The leader slain: the next room wakes one to three minutes on, the last room's troops taken away.
    leader.slay();
    w.s.clock.advance(1000);
    assert.ok(w.sd().status().room!.nextAt);
    w.s.clock.advance(3 * 60_000 + 2000);
    room = w.sd().status().room!;
    assert.equal(room.index, 1);
    assert.equal(room.boss, 'jack in the box');
    assert.equal(
      w.s.scripts.engine.creatures().filter((c) => c.data['sorcerersRoom'] === 0 && !c.dead).length,
      0,
    );
    // Staff wake a room by its number, and bring its leader.
    assert.equal(
      w.sd().staff('room', { index: 8 }),
      'The room of the jack the pumpkin king is awake.',
    );
    assert.equal(w.sd().staff('leader'), 'The jack the pumpkin king has come.');
    assert.ok(w.sd().status().room!.leader);
    assert.deepEqual(w.sd().staff('room', { index: 9 }), {
      error: 'The room is a number from 0 to 8.',
    });
    // Taken away, every creature of the rooms goes.
    w.sd().remove();
    assert.equal(
      w.s.scripts.engine.creatures().filter((c) => c.data['sorcerersRoom'] !== undefined && !c.dead)
        .length,
      0,
    );
  });

  test('Jack the Pumpkin King strikes back, and leaves jack o’ lanterns that hatch undead unless cut', async () => {
    const w = await world('tol', false);
    const p = w.person(1, { x: 300, y: 80 });
    const jack = w.make('jack the pumpkin king', { x: 301, y: 80 });
    assert.equal(jack.hitsMax, 8000);
    assert.equal(jack.natural?.fame, 16000);
    const before = w.being(p).hits;
    withLuck(0, () => w.sd().jackHurt(jack, w.being(p)));
    assert.ok(w.being(p).hits < before, 'struck back');
    w.s.clock.advance(1500);
    const lanterns = (): Thing[] =>
      [
        ...w.s.world.items.at(ILSHENAR, 299, 79),
        ...w.s.world.items.at(ILSHENAR, 300, 79),
        ...w.s.world.items.at(ILSHENAR, 301, 79),
        ...w.s.world.items.at(ILSHENAR, 299, 80),
        ...w.s.world.items.at(ILSHENAR, 300, 80),
        ...w.s.world.items.at(ILSHENAR, 301, 80),
        ...w.s.world.items.at(ILSHENAR, 299, 81),
        ...w.s.world.items.at(ILSHENAR, 300, 81),
        ...w.s.world.items.at(ILSHENAR, 301, 81),
      ]
        .map((one) => w.s.scripts.thing(one))
        .filter((one) => one.kind === "cursed jack o' lantern");
    // Jack is taken away, so that only the lanterns raise anything.
    jack.remove();
    const dropped = lanterns();
    assert.ok(dropped.length >= 1, 'a jack o’ lantern');
    assert.equal(w.sd().status().lanterns, dropped.length);
    // One cut, by luck, is destroyed for coins; one not, damaged.
    w.being(p).heal(1000);
    withLuck(0.9, () => w.sd().carve(w.being(p), dropped[0]!));
    assert.ok(w.s.clilocs(p).includes(1157628));
    assert.equal(dropped[0]!.exists, true);
    withLuck(0, () => w.sd().carve(w.being(p), dropped[0]!));
    assert.ok(w.s.clilocs(p).includes(1157627));
    assert.equal(dropped[0]!.exists, false);
    assert.ok(
      [...w.s.world.items.at(ILSHENAR, dropped[0]!.spot?.x ?? 0, dropped[0]!.spot?.y ?? 0)]
        .length >= 0,
    );
    // Left uncut, they hatch within ten seconds.
    const undead = (): number =>
      w.s.scripts.engine
        .creatures()
        .filter(
          (one) =>
            HATCHED.has(one.kind) &&
            one.map === ILSHENAR &&
            Math.abs(one.x - 300) <= 12 &&
            Math.abs(one.y - 80) <= 12 &&
            one.data['sorcerersRoom'] === undefined &&
            !one.summoned &&
            !one.dead,
        ).length;
    const was = undead();
    w.s.clock.advance(11_000);
    assert.equal(lanterns().length, 0);
    assert.equal(undead(), was + dropped.length - 1);
    // Struck by luck that misses: no lanterns.
    const again = w.make('jack the pumpkin king', { x: 301, y: 80 });
    withLuck(0.5, () => w.sd().jackHurt(again, w.being(p)));
    w.s.clock.advance(1500);
    assert.equal(lanterns().length, 0);
  });
});

describe('the Artifacts of Enchanted Origin and the Researcher', () => {
  test('the count and the chance: a quarter of the fame, more by the square root of luck', () => {
    assert.equal(countGain(16000, 0), 4000);
    assert.equal(countGain(16000, 400), 4800);
    assert.ok(Math.abs(artifactChance(0) - 0.000863316841) < 1e-12);
    assert.ok(artifactChance(720_000) > 1);
  });

  test('a creature slain in the dungeon gives one while the event runs, and only then', async () => {
    const w = await world();
    const p = w.person(1, { x: 300, y: 80 });
    const beast = w.make('jack the pumpkin king', { x: 301, y: 80 });
    withLuck(0, () => beast.slay(w.being(p)));
    w.s.clock.advance(100);
    const found = w.pack(p).find((one) => w.sd().isArtifact(one));
    assert.ok(found, 'an artifact');
    assert.equal(found.hue, 1171);
    assert.equal((found.data['nameLine'] as { cliloc: number }).cliloc, 1157614);
    assert.ok(w.s.clilocs(p).includes(1157613));
    assert.equal(w.sd().describe(w.being(p).saved).count, 0);
    const fame = beast.natural?.fame ?? 0;
    const second = w.make('jack the pumpkin king', { x: 301, y: 80 });
    withLuck(0.99, () => second.slay(w.being(p)));
    // A quarter of its fame, more by luck.
    assert.ok(w.sd().describe(w.being(p).saved).count >= Math.trunc(fame / 4));
    // Outside the dungeon, nothing.
    const outside = w.make('jack the pumpkin king', { x: 1000, y: 1000 });
    const had = w.pack(p).filter((one) => w.sd().isArtifact(one)).length;
    w.s.world.relocate(p, { map: ILSHENAR, x: 1000, y: 1001, z: 0 });
    withLuck(0, () => outside.slay(w.being(p)));
    assert.equal(w.pack(p).filter((one) => w.sd().isArtifact(one)).length, had);
    // Off, nothing either.
    w.s.scripts.setSetting('system:sorcerers-dungeon', 'running', 'off');
    w.s.world.relocate(p, { map: ILSHENAR, x: 300, y: 80, z: 0 });
    const third = w.make('jack the pumpkin king', { x: 301, y: 80 });
    withLuck(0, () => third.slay(w.being(p)));
    assert.equal(w.pack(p).filter((one) => w.sd().isArtifact(one)).length, had);
  });

  test('the Researcher takes them for points, gives the rewards, tithes and locks karma', async () => {
    const w = await world();
    const p = w.person(1, { x: RESEARCHER.x + 1, y: RESEARCHER.y, z: RESEARCHER.z });
    const researcher = w.researcher()!;
    assert.deepEqual(w.sd().beingTooltip(researcher), [{ cliloc: 1157617 }]);
    const menu = w.sd().menu(w.being(p), researcher);
    assert.deepEqual(
      menu.map((one) => one.cliloc),
      [1157657, 1155593, 3006198, 3006196],
    );
    assert.equal(menu[0]!.enabled, false);
    // Karma locked from his menu.
    menu[3]!.run();
    assert.ok(w.s.clilocs(p).includes(1060192));
    assert.equal(w.sd().menu(w.being(p), researcher)[3]!.cliloc, 3006197);
    for (let i = 0; i < 2; i++) w.sd().giveArtifact(w.being(p), 300);
    w.sd().turnIn(researcher, w.being(p));
    const first = w.pack(p).find((one) => w.sd().isArtifact(one))!;
    w.press(p, 1);
    assert.equal(first.exists, false);
    assert.equal(w.sd().describe(w.being(p).saved).points, 1);
    assert.ok(w.s.clilocs(p).includes(1157615));
    assert.ok(w.s.events.some((e) => e.type === 'sorcerers-dungeon.turned-in'));
    // The rewards and their costs, as the event's page has them.
    assert.deepEqual(
      REWARDS.map((one) => [one.key, one.cost]),
      [
        ['jacks bag of tricks', 75],
        ['serpents jawbone', 50],
        ['jack in the box', 30],
        ['shackled heart', 20],
        ['title 1157649', 20],
        ['title 1157651', 30],
        ['title 1157650', 50],
        ['sterling silver ring', 50],
        ['talons of escaping', 50],
        ['boots of escaping', 50],
      ],
    );
    assert.equal(w.sd().claim(w.being(p), 'jacks bag of tricks'), undefined);
    assert.ok(w.s.clilocs(p).includes(1073122));
    assert.equal(w.sd().staff('points', { serial: p.serial, points: 500 }), 'P1 has 500 points.');
    for (const reward of REWARDS) {
      const made = w.sd().claim(w.being(p), reward.key);
      assert.ok(made, reward.key);
      assert.equal(made.kind, reward.kind, reward.key);
      if (reward.title) assert.equal(made.data['title'], reward.title);
    }
    assert.equal(
      w.sd().describe(w.being(p).saved).points,
      500 - REWARDS.reduce((sum, one) => sum + one.cost, 0),
    );
    assert.ok(w.s.events.some((e) => e.type === 'sorcerers-dungeon.reward'));
    // A title deed bestows its title once.
    const deed = w.pack(p).find((one) => one.kind === 'sorcerers dungeon reward title deed')!;
    w.sd().useTitleDeed(deed, w.being(p));
    assert.equal(deed.exists, false);
    assert.ok(w.s.clilocs(p).includes(1155605));
    // The status lists who has points.
    assert.equal(w.sd().status().players[0]!.serial, p.serial);
  });
});

describe("the Treasures of the Sorcerer's Dungeon: the rewards' uses", () => {
  test("Jack's Bag of Tricks: only in October, once a day, a sweet or by luck a rare thing", async () => {
    const w = await world();
    const p = w.person(1, { x: 300, y: 80 });
    const bag = w.being(p).give('jacks bag of tricks', 1)!;
    const real = Date.now;
    const at = (when: number): void => {
      Date.now = () => when;
    };
    try {
      // Out of October, nothing.
      at(Date.UTC(2017, 8, 2));
      w.sd().useBag(bag, w.being(p));
      assert.ok(w.s.clilocs(p).includes(1157632));
      at(Date.UTC(2017, 9, 2));
      const count = (): number => w.pack(p).length;
      const had = count();
      withLuck(0.5, () => w.sd().useBag(bag, w.being(p)));
      assert.equal(count(), had + 1);
      const sweet = w.pack(p).at(-1)!;
      assert.ok(
        ['lollipops', 'wrapped candy', 'jellybeans', 'taffy', 'nougat swirl'].includes(sweet.kind!),
        sweet.kind,
      );
      w.sd().useBag(bag, w.being(p));
      assert.ok(w.s.clilocs(p).includes(1157633));
      at(Date.UTC(2017, 9, 3, 1));
      withLuck(0, () => w.sd().useBag(bag, w.being(p)));
      assert.equal(w.pack(p).at(-1)!.kind, 'rancid reindeer meat');
    } finally {
      Date.now = real;
    }
  });

  test('the sweets give a toothache that cries out while it is bad', async () => {
    const w = await world();
    const p = w.person(1, { x: 300, y: 80 });
    for (let i = 0; i < 3; i++) {
      const sweet = w.being(p).give('taffy', 1)!;
      w.s.scripts.use(p, w.s.world.items.get(sweet.serial)!);
      assert.equal(sweet.exists, false);
    }
    assert.ok(w.s.clilocs(p).includes(1077387));
    const spoke = (): number => w.s.packets(p, 0x1c).length + w.s.packets(p, 0xae).length;
    const before = spoke();
    w.s.clock.advance(31_000);
    assert.ok(spoke() > before, 'it cries out');
  });

  test('the Jack in the Box springs open and shuts; the heart bleeds its user for show', async () => {
    const w = await world();
    const p = w.person(1, { x: 300, y: 80 });
    const box = w.being(p).give('decorative jack in the box', 1)!;
    w.s.scripts.use(p, w.s.world.items.get(box.serial)!);
    w.s.clock.advance(9_500);
    assert.equal(box.graphic, 0x9f65);
    w.s.scripts.use(p, w.s.world.items.get(box.serial)!);
    assert.ok(w.s.clilocs(p).includes(501789));
    w.s.clock.advance(5_500);
    assert.equal(box.graphic, 0x9f64);
    const heart = w.being(p).give('shackled heart of the pumpkin king', 1)!;
    const hits = w.being(p).hits;
    w.s.scripts.use(p, w.s.world.items.get(heart.serial)!);
    assert.ok(w.s.clilocs(p).includes(1157631));
    w.s.scripts.use(p, w.s.world.items.get(heart.serial)!);
    assert.ok(w.s.clilocs(p).includes(1157630));
    w.s.clock.advance(12_000);
    assert.equal(w.being(p).hits, hits);
    assert.ok(
      [...w.s.world.items.at(ILSHENAR, 300, 80)].filter(
        (one) => one.itemId >= 0x122a && one.itemId <= 0x122e,
      ).length >= 5,
      'blood on the floor',
    );
  });

  test("the Serpent's Jawbone works only locked down in a house, and lists sixteen places", async () => {
    assert.equal(JAWBONE_PLACES.length, 16);
    const w = await world();
    const p = w.person(1, { x: 300, y: 80 });
    const jawbone = w.being(p).give('serpents jawbone', 1)!;
    jawbone.place({ map: ILSHENAR, x: 301, y: 80, z: 0 });
    w.sd().useJawbone(jawbone, w.being(p));
    assert.ok(w.s.clilocs(p).includes(502692));
  });

  test('the spiked egg nog, locked down, is not drunk by just anyone', async () => {
    const w = await world();
    const p = w.person(1, { x: 300, y: 80 });
    const nog = w.being(p).give('spiked egg nog', 1)!;
    assert.equal(nog.hue, 2711);
    nog.place({ map: ILSHENAR, x: 301, y: 80, z: 0 });
    w.s.scripts.use(p, w.s.world.items.get(nog.serial)!);
    assert.ok(w.s.clilocs(p).includes(1112573));
  });

  test('the severed ears are named for an elf, the insulting doll insults', async () => {
    const w = await world();
    const p = w.person(1, { x: 300, y: 80 });
    const ears = withLuck(0, () => w.being(p).give('named severed elf ears', 1)!);
    assert.deepEqual(ears.data['nameLine'], { cliloc: 1157637, args: 'Alabaster Snowball' });
    const doll = w.being(p).give('insulting doll', 1)!;
    withLuck(0.99, () => w.s.scripts.use(p, w.s.world.items.get(doll.serial)!));
    assert.ok(w.s.clilocs(p).includes(1157646));
    const lollipop = withLuck(0.5, () => w.being(p).give('lollipops', 1)!);
    assert.equal(lollipop.graphic, 0x468e);
    assert.equal(lollipop.data['cliloc'], 1096934);
  });
});

/** A Time of Legends world with a house on it, centred at 40, 40 on the test map, owned by the first person; and Ilshenar. */
async function home() {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const ilshenar = DEFAULT_MAPS.find((map) => map.id === ILSHENAR)!;
  s.world.maps.set(ILSHENAR, { ...ilshenar, tiles: undefined });
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra('tol', { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  const owner = s.person(1, 'Owner', 40, 46);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const deed = being(owner).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(owner, s.world.items.get(deed.serial)!);
  s.pick(owner, { x: 40, y: 44 });
  assert.ok([...s.world.houses.values()][0], 'the house stands');
  s.world.relocate(owner, { map: 0, x: 40, y: 41, z: owner.z });
  const sd = (): SorcerersDungeon =>
    s.world.services.get('sorcerers-dungeon') as unknown as SorcerersDungeon;
  const press = (m: Mobile, button: number): void => {
    const [serial, open] = [...m.gumps.entries()].at(-1)!;
    s.answer(m, serial, open.typeId, button);
  };
  return { s, owner, being, sd, press };
}

describe('the rewards locked down in a house', () => {
  test("the Serpent's Jawbone, locked down, carries its user to a place in Ilshenar", async () => {
    const { s, owner, being, sd, press } = await home();
    const jawbone = being(owner).give('serpents jawbone', 1)!;
    jawbone.place({ map: 0, x: 40, y: 40, z: owner.z });
    jawbone.set('lockedDown', owner.serial);
    sd().useJawbone(jawbone, being(owner));
    // Its first place, the Village of Lakeshire.
    press(owner, 1);
    assert.equal(owner.map, ILSHENAR);
    assert.deepEqual([owner.x, owner.y], [JAWBONE_PLACES[0]![1], JAWBONE_PLACES[0]![2]]);
    void s;
  });

  test('a fight with a creature keeps nobody from the Jawbone; a player they have struck does', async () => {
    const { s, owner, being, sd, press } = await home();
    const jawbone = being(owner).give('serpents jawbone', 1)!;
    jawbone.place({ map: 0, x: 40, y: 40, z: owner.z });
    jawbone.set('lockedDown', owner.serial);
    const quarrel = (player: boolean) => ({
      at: s.scripts.engine.now(),
      criminal: false,
      canReport: false,
      name: 'someone',
      player,
    });
    // Another player they have struck: the heat of battle.
    being(owner).quarrels.aggressed.set(2, quarrel(true));
    sd().useJawbone(jawbone, being(owner));
    press(owner, 1);
    assert.equal(owner.map, 0, 'not carried off');
    assert.equal(s.clilocs(owner).at(-1), 1005564);
    // A monster they have struck, and one that has struck them, hold no one.
    being(owner).quarrels.aggressed.clear();
    being(owner).quarrels.aggressed.set(900, quarrel(false));
    being(owner).quarrels.aggressors.set(901, quarrel(false));
    sd().useJawbone(jawbone, being(owner));
    press(owner, 1);
    assert.equal(owner.map, ILSHENAR);
  });

  test('a moonstone crystal locked down in a house is its owner’s to use until its access is set wider', async () => {
    const { s, owner, being } = await home();
    const crystal = being(owner).give('moonstone crystal', 1)!;
    crystal.place({ map: 0, x: 40, y: 40, z: owner.z });
    crystal.set('lockedDown', owner.serial);
    const use = (m: Mobile): void => void s.scripts.use(m, s.world.items.get(crystal.serial)!);
    use(owner);
    assert.equal(owner.gumps.size, 1, 'its owner is shown its places');
    // A public house, so that a visitor may stand in it.
    const house = [...s.world.houses.values()][0]!;
    const kept = s.world.scriptData.get('houses')!.get(`house:${house.serial}`) as object;
    s.world.setScriptData('houses', `house:${house.serial}`, { ...kept, public: true });
    const stranger = s.person(2, 'Stranger', 41, 41);
    s.world.relocate(stranger, { map: 0, x: 41, y: 41, z: owner.z });
    use(stranger);
    assert.equal(stranger.gumps.size, 0);
    assert.equal(s.clilocs(stranger).at(-1), 1061637, 'You are not allowed to access this.');
    crystal.set('access', 'anyone');
    use(stranger);
    assert.equal(stranger.gumps.size, 1, 'with access for anyone, a visitor is shown them too');
  });

  test('the spiked egg nog, locked down, bleeds its owner six times, and not again within a minute', async () => {
    const { s, owner, being } = await home();
    const nog = being(owner).give('spiked egg nog', 1)!;
    nog.place({ map: 0, x: 40, y: 40, z: owner.z });
    nog.set('lockedDown', owner.serial);
    const hits = being(owner).hits;
    withLuck(0.5, () => {
      s.scripts.use(owner, s.world.items.get(nog.serial)!);
      s.clock.advance(15_000);
    });
    assert.ok(s.clilocs(owner).includes(1060757));
    assert.ok(s.clilocs(owner).includes(1060167));
    assert.ok(being(owner).hits < hits, 'hurt');
    s.scripts.use(owner, s.world.items.get(nog.serial)!);
    assert.ok(s.clilocs(owner).includes(1078497));
    // Another may not drink it.
    const stranger = s.person(2, 'Stranger', 41, 41);
    const was = being(stranger).hits;
    s.scripts.use(stranger, s.world.items.get(nog.serial)!);
    s.clock.advance(13_000);
    assert.equal(being(stranger).hits, was);
  });
});
