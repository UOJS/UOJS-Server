import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { loadContent } from '../src/world/content.ts';
import type { DecorationList, Region, SpawnPoint, Teleporter } from '../src/world/content.ts';
import { DEFAULT_START_CITIES, startCitiesNow } from '../src/world/definitions.ts';
import type { EraKey } from '../src/world/eras.ts';
import { havenProblem } from '../src/world/haven.ts';
import { placeAt, regionAt } from '../src/world/law.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES, checkSkill, setSkill } from '../src/world/skills.ts';
import type { NewHaven } from '../scripts/game/features/new-haven/index.ts';
import { ML_QUESTS } from '../scripts/game/quests/_ml-quests.ts';
import { ML_BUTTON, mlWorld } from './support/ml-quests.ts';
import { scene } from './support/scene.ts';

/**
 * New Haven, of Mondain's Legacy's era (Publish 2007, before Stygian Abyss),
 * in place of the Haven of before on Trammel: the start city, the regions,
 * spawns, decoration, teleporters, moongate and inn each of its own Haven's
 * era, Uzeraan's Turmoil gone with the Haven of before, and the skill
 * trainers' apprentice quests with their faster learning in their areas.
 */

const CHIVALRY = SKILL_NAMES.indexOf('Chivalry');
const TRAMMEL = {
  id: 1,
  name: 'Trammel',
  fileIndex: 1,
  width: 7168,
  height: 4096,
  trammelRules: true,
  tiles: undefined,
};

/** A world of an era with Trammel open and no map files: its Haven is its era's. */
async function world(
  era: EraKey,
  content: Partial<ReturnType<typeof scene>['world']['content']> = {},
) {
  const s = scene();
  s.world.maps.set(1, TRAMMEL);
  s.world.content = { ...s.world.content, ...content };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  return s;
}

describe('New Haven: the era it is of', () => {
  test('a new character starts in Haven before Mondain’s Legacy and in New Haven, at its bank, from it', () => {
    const named = (era: EraKey) =>
      startCitiesNow(DEFAULT_START_CITIES, { era, mapOpen: () => true })
        .filter((city) => /Haven/.test(city.city))
        .map((city) => [city.city, city.building, city.x, city.y, city.z]);
    assert.deepEqual(named('aos'), [['Haven', "Uzeraan's Mansion", 3618, 2591, 0]]);
    assert.deepEqual(named('se'), [['Haven', "Uzeraan's Mansion", 3618, 2591, 0]]);
    assert.deepEqual(named('ml'), [['New Haven', 'New Haven Bank', 3503, 2574, 14]]);
    assert.deepEqual(named('ej'), [['New Haven', 'New Haven Bank', 3503, 2574, 14]]);
    const ml = startCitiesNow(DEFAULT_START_CITIES, { era: 'ml', mapOpen: () => true });
    assert.equal(ml.length, 10, 'the nine cities and New Haven');
    assert.equal(ml.at(-1)?.description, 1150168, 'last, to a client that places cities by order');
    const placed = startCitiesNow(DEFAULT_START_CITIES, { era: 'ml', mapOpen: () => true }, true);
    assert.equal(placed[0]?.description, 1150168, 'first, to one told where each is');
  });

  test('regions: New Haven’s town, island and moongate from Mondain’s Legacy, the Haven of before’s until it', async () => {
    const regions: Region[] = [
      {
        name: 'New Haven',
        map: 1,
        kind: 'town',
        guarded: true,
        rects: [[3423, 2480, 111, 143]],
        place: 'new haven',
        since: 'ml',
      },
      {
        name: 'Haven Island',
        map: 1,
        kind: 'no housing',
        guarded: false,
        rects: [[3314, 2345, 500, 750]],
        place: 'new haven',
        since: 'ml',
      },
      {
        name: 'New Haven Moongate',
        map: 1,
        kind: 'town',
        guarded: true,
        rects: [[3446, 2674, 10, 10]],
        place: 'new haven',
        since: 'ml',
      },
      {
        name: 'Haven',
        map: 1,
        kind: 'town',
        guarded: true,
        rects: [[3590, 2460, 118, 225]],
        place: 'old haven',
        until: 'ml',
      },
      {
        name: 'Haven Moongate',
        map: 1,
        kind: 'town',
        guarded: true,
        rects: [[3755, 2763, 17, 13]],
        place: 'old haven',
        until: 'ml',
      },
    ];
    const at = (x: number, y: number) => ({ map: 1, x, y });
    const aos = await world('aos', { regions });
    assert.equal(regionAt(aos.world, at(3650, 2550))?.name, 'Haven');
    assert.equal(regionAt(aos.world, at(3763, 2771))?.name, 'Haven Moongate');
    assert.equal(regionAt(aos.world, at(3500, 2550)), undefined, 'no New Haven before its era');
    assert.equal(placeAt(aos.world, at(3400, 2700), 'no housing'), undefined);
    const ml = await world('ml', { regions });
    assert.equal(regionAt(ml.world, at(3500, 2550))?.name, 'New Haven');
    assert.equal(regionAt(ml.world, at(3450, 2677))?.name, 'New Haven Moongate');
    assert.equal(regionAt(ml.world, at(3650, 2550)), undefined, 'the Haven of before is gone');
    assert.equal(regionAt(ml.world, at(3763, 2771)), undefined);
    // The island has no housing; within the town, it is the town that is asked for first.
    assert.equal(placeAt(ml.world, at(3400, 2700), 'no housing')?.name, 'Haven Island');
    assert.equal(ml.scripts.engine.placeAt(at(3500, 2550))?.name, 'New Haven');
    assert.equal(ml.scripts.engine.placeAt(at(3400, 2700))?.kind, 'no housing');
  });

  test('spawns, teleporters and decoration of the Haven of before are until Mondain’s Legacy; raised, they are taken away as it comes', async () => {
    const point = (id: string, more: Partial<SpawnPoint>): SpawnPoint => ({
      id,
      name: id,
      map: 1,
      x: 3650,
      y: 2550,
      z: 0,
      range: 2,
      max: 1,
      minDelay: 60,
      maxDelay: 60,
      entries: [{ kind: 'skeleton', max: 1 }],
      ...more,
    });
    const spawns = [
      point('old', { place: 'old haven', since: 'uor', until: 'ml' }),
      point('new', { place: 'new haven', since: 'ml', x: 3500 }),
    ];
    const lists: DecorationList[] = [
      {
        file: 'Trammel/haven.cfg',
        maps: [1],
        since: 'aos',
        until: 'ml',
        place: 'old haven',
        type: 'Static',
        graphic: 0x0b97,
        spots: [[3650, 2550, 0]],
      },
      {
        file: 'Trammel/NewHaven.cfg',
        maps: [1],
        since: 'ml',
        place: 'new haven',
        type: 'Static',
        graphic: 0x0b98,
        spots: [[3500, 2550, 0]],
      },
    ];
    const s = await world('aos', { spawns, decoration: { lists, books: {}, classes: {} } });
    const spawner = s.world.services.get('world-spawns') as unknown as {
      generate(): { points: number };
      status(): { open: number; raised: number };
    };
    const decoration = s.world.services.get('decoration') as unknown as {
      generate(): { placed: number };
      status(): { open: number; placed: number };
    };
    // Only these two points are on the island: the game's own systems keep others elsewhere (the town escorts').
    const skeletonsAt = (x: number) =>
      [...s.world.mobiles.values()].filter(
        (m) => m.npc && m.map === 1 && Math.abs(m.x - x) <= 3 && Math.abs(m.y - 2550) <= 3,
      ).length;
    spawner.generate();
    s.clock.advance(70_000);
    assert.equal(skeletonsAt(3650), 1, "the Haven of before's point is raised");
    assert.equal(skeletonsAt(3500), 0, "New Haven's is not, before its era");
    assert.equal(decoration.generate().placed, 1);
    const thingsAt = (x: number) =>
      [...s.world.items.all()].filter(
        (i) =>
          i.place.kind === 'world' && i.place.map === 1 && i.place.x === x && i.place.y === 2550,
      );
    assert.equal(thingsAt(3650).length, 1, "the Haven of before's decoration stands");
    // The world moves on to Mondain's Legacy (the scripts are read again).
    s.world.setEra('ml', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const spawnerNow = s.world.services.get('world-spawns') as unknown as typeof spawner;
    spawnerNow.generate();
    s.clock.advance(70_000);
    assert.equal(skeletonsAt(3650), 0, "the Haven of before's point taken away, with what it kept");
    assert.equal(skeletonsAt(3500), 1, "New Haven's raised");
    const decorationNow = s.world.services.get('decoration') as unknown as typeof decoration;
    decorationNow.generate();
    assert.equal(thingsAt(3650).length, 0, "the Haven of before's decoration taken away");
    assert.equal(thingsAt(3500).length, 1, "New Haven's placed");
  });

  test('a teleporter of the Haven of before does nothing from Mondain’s Legacy', async () => {
    const spot = (x: number, y: number) => ({ map: 1, x, y, z: 0 });
    const teleporters: Teleporter[] = [
      { from: spot(3600, 2600), to: spot(3610, 2610), place: 'old haven', until: 'ml' },
      { from: spot(3508, 2777), to: spot(3520, 2790), place: 'new haven', since: 'ml' },
    ];
    for (const [era, old, fresh] of [
      ['aos', [3610, 2610], [3508, 2777]],
      ['ml', [3600, 2600], [3520, 2790]],
    ] as const) {
      const s = await world(era, { teleporters });
      const m = s.person(1, 'Walker', 3500, 2500);
      for (const [from, to] of [
        [[3600, 2600], old],
        [[3508, 2777], fresh],
      ] as const) {
        s.world.relocate(m, spot(from[0], from[1]));
        s.scripts.stepped(m);
        assert.deepEqual([m.x, m.y], [...to], `${era}: from ${from.join(',')}`);
      }
    }
  });

  test('the public moongate: Haven’s on its hill before Mondain’s Legacy, New Haven’s from it, and the old one taken away', async () => {
    const gatesOf = (s: ReturnType<typeof scene>) =>
      (
        s.world.services.get('public-moongates') as unknown as {
          gates(): readonly {
            map: number;
            towns: readonly { name: string; x: number; y: number; z: number }[];
          }[];
        }
      )
        .gates()
        .find((one) => one.map === 1)!
        .towns.filter((town) => /Haven/.test(town.name))
        .map((town) => [town.name, town.x, town.y, town.z]);
    const gateAt = (s: ReturnType<typeof scene>, x: number, y: number) =>
      [...s.world.items.all()].filter(
        (i) =>
          i.place.kind === 'world' &&
          i.place.map === 1 &&
          i.place.x === x &&
          i.place.y === y &&
          i.data?.kind === 'public moongate',
      ).length;
    const s = await world('aos');
    assert.deepEqual(gatesOf(s), [['Haven', 3763, 2771, 50]]);
    assert.equal(gateAt(s, 3763, 2771), 1);
    s.world.setEra('ml', { by: 'a test', backup: null });
    await s.scripts.load(null);
    assert.deepEqual(gatesOf(s), [['New Haven', 3450, 2677, 25]]);
    assert.equal(gateAt(s, 3763, 2771), 0, "Haven's gate is taken away");
    assert.equal(gateAt(s, 3450, 2677), 1);
  });

  test('the inn: the Albatross in the Haven of before, New Haven’s inn from Mondain’s Legacy', async () => {
    for (const [era, inside, outside] of [
      ['aos', [3666, 2645], [3500, 2515]],
      ['ml', [3500, 2515], [3666, 2645]],
    ] as const) {
      const s = await world(era);
      const m = s.person(1, 'Sleeper', inside[0], inside[1]);
      s.world.relocate(m, { map: 1, x: inside[0], y: inside[1], z: 0 });
      s.scripts.stepped(m);
      assert.ok(
        s.scripts.being(m).regions.some((r) => /inn|Albatross/i.test(r)),
        `${era}: an inn`,
      );
      s.world.relocate(m, { map: 1, x: outside[0], y: outside[1], z: 0 });
      s.scripts.stepped(m);
      assert.ok(
        !s.scripts.being(m).regions.some((r) => /inn|Albatross/i.test(r)),
        `${era}: not one`,
      );
    }
  });

  test("Uzeraan's Turmoil is not raised from Mondain's Legacy, its mansion being the Haven of before's", async () => {
    const s = await world('ml');
    const haven = s.world.services.get('haven') as unknown as { generate(): number };
    assert.equal(haven.generate(), 0);
  });

  test('where the map and the era disagree, the warning says the island has neither Haven', () => {
    assert.match(
      havenProblem('old haven', 'ml') ?? '',
      /New Haven \(its decoration, spawns, moongate, its skill trainers and their quests\) is left out/,
    );
    assert.match(
      havenProblem('new haven', 'aos') ?? '',
      /New Haven's being of Mondain's Legacy's era/,
    );
  });

  test('content of one Haven is still left out where the map has the other', async () => {
    const { mkdtemp, writeFile, rm } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const { createLogger } = await import('../src/log.ts');
    const dir = await mkdtemp(join(tmpdir(), 'uojs-new-haven-'));
    try {
      await writeFile(
        join(dir, 'regions.json'),
        JSON.stringify([
          {
            name: 'New Haven',
            map: 1,
            kind: 'town',
            guarded: true,
            rects: [[0, 0, 1, 1]],
            place: 'new haven',
            since: 'ml',
          },
          {
            name: 'Haven',
            map: 1,
            kind: 'town',
            guarded: true,
            rects: [[0, 0, 1, 1]],
            place: 'old haven',
            until: 'ml',
          },
        ]),
      );
      const names = (haven: 'old haven' | 'new haven') =>
        loadContent(dir, createLogger('error'), haven).regions.map((r) => [
          r.name,
          r.since,
          r.until,
        ]);
      assert.deepEqual(names('new haven'), [['New Haven', 'ml', undefined]]);
      assert.deepEqual(names('old haven'), [['Haven', undefined, 'ml']]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("New Haven's apprentices", () => {
  /** The quests' world with the old town's training ground marked out on its map, and Aelorn the chivalry instructor. */
  async function apprentices() {
    const w = await mlWorld();
    w.s.world.content = {
      ...w.s.world.content,
      regions: [
        ...w.s.world.content.regions,
        {
          name: 'Old Haven Training',
          map: 0,
          kind: 'area',
          guarded: false,
          rects: [[300, 300, 20, 20]],
          since: 'ml',
          type: 'apprentice',
          place: 'new haven',
        },
      ],
    };
    const aelorn = w.giver('aelorn', 121, 120);
    const apprenticeship = (): NewHaven =>
      w.s.world.services.get('new-haven') as unknown as NewHaven;
    const go = (m: Mobile, x: number, y: number): void => {
      w.s.world.relocate(m, { map: 0, x, y, z: 0 });
      w.s.scripts.stepped(m);
    };
    return { ...w, aelorn, apprenticeship, go };
  }

  test("the skill trainers' 26 quests and the craftsmen's 11, from Mondain's Legacy", () => {
    const apprentice = [...ML_QUESTS.values()].filter((q) =>
      q.objectives.some((o) => o.kind === 'apprentice'),
    );
    assert.equal(apprentice.length, 26);
    assert.ok(
      apprentice.every((q) => q.objectives.length === 1 && q.canOffer && q.completeMessage),
    );
    const paladin = ML_QUESTS.get('cleansing old haven')!;
    assert.deepEqual(paladin.objectives[0], {
      kind: 'apprentice',
      skill: 'Chivalry',
      cap: 50,
      area: 'Old Haven Training',
      enter: 1077720,
      leave: 1077721,
    });
    assert.deepEqual(paladin.rewards, [{ item: 'bulwark leggings', name: 1077727 }]);
    for (const key of [
      'split ends',
      'bakers dozen',
      'stitch in time',
      'battered bucklers',
      'chop chop on the double',
      'shot an arrow into the air',
      'comfortable seating',
      'the pen is mightier',
      'more ore please',
      'clockwork puzzle',
      'delicious fishes',
    ])
      assert.ok(ML_QUESTS.has(key), key);
  });

  test('offered only below 50; accepted, learnt faster in its area with the Accelerated Skillgain icon; at 50 done, and rewarded', async () => {
    const w = await apprentices();
    const master = w.s.person(2, 'Master', 120, 121, { [CHIVALRY]: 60 });
    w.talk(master, w.aelorn);
    assert.equal(w.s.world.services.get('ml-quests') !== undefined, true);
    assert.deepEqual(w.keys(master), [], 'nothing to teach one who knows it');

    const hero = w.s.person(1, 'Squire', 120, 120, { [CHIVALRY]: 5 });
    w.take(hero, w.aelorn);
    assert.deepEqual(w.keys(hero), ['cleansing old haven']);
    // Its window: "Increase Chivalry to 50".
    w.service().questButton(w.being(hero));
    w.press(hero, ML_BUTTON.firstRow);
    w.press(hero, ML_BUTTON.next);
    assert.match(w.layout(hero), /1077485/);
    assert.match(
      w.layout(hero),
      /#1044111	50|#1044111\t50/,
      "the client's word for Chivalry, and 50",
    );

    // Outside its area, a beginner's one to four tenths at a time.
    const before = hero.skills[CHIVALRY]!;
    checkSkill(w.s.world, hero, CHIVALRY, 0.5);
    const plain = hero.skills[CHIVALRY]! - before;
    assert.ok(plain >= 1 && plain <= 4, `gained ${plain}`);
    assert.equal(w.being(hero).buffs.length, 0);

    // Into the training ground: told so, and the icon.
    w.go(hero, 310, 310);
    assert.ok(
      w.s.clilocs(hero).includes(1077720),
      'Your Chivalry potential is greatly enhanced while questing in this area.',
    );
    const icon = w.being(hero).buffs.find((b) => b.icon === 0x402);
    assert.ok(icon, 'the Arcane Empowerment picture');
    assert.deepEqual([icon.title, icon.secondary, icon.args], [1078511, 1078512, 'Chivalry']);
    assert.deepEqual(
      w
        .apprenticeship()
        .apprentices()
        .map((a) => [a.name, a.quests[0]?.skill, a.quests[0]?.inArea]),
      [['Squire', 'Chivalry', true]],
    );
    // Two to four times as much a gain there (below 10.0, where every use teaches one to four tenths).
    const seen = new Set<number>();
    for (let i = 0; i < 40; i++) {
      setSkill(w.s.world, hero, CHIVALRY, 5);
      const was = hero.skills[CHIVALRY]!;
      checkSkill(w.s.world, hero, CHIVALRY, 0.5);
      const gained = hero.skills[CHIVALRY]! - was;
      assert.ok(gained >= 2 && gained <= 16, `gained ${gained}`);
      seen.add(gained);
    }
    assert.ok(seen.size > 1, 'by chance, two to four times');
    // Out again: told so, and the icon goes.
    w.go(hero, 120, 120);
    assert.ok(w.s.clilocs(hero).includes(1077721));
    assert.ok(!w.being(hero).buffs.some((b) => b.icon === 0x402));

    // At 50 the objective is done, with the quest's own words.
    w.go(hero, 310, 310);
    setSkill(w.s.world, hero, CHIVALRY, 49.9);
    const random = Math.random;
    Math.random = () => 0;
    try {
      checkSkill(w.s.world, hero, CHIVALRY, 0.5);
    } finally {
      Math.random = random;
    }
    w.s.clock.advance(100);
    assert.ok(hero.skills[CHIVALRY]! >= 500);
    assert.ok(
      w.s.clilocs(hero).includes(1077725),
      'You have achieved the rank of Apprentice Paladin.',
    );
    assert.ok(!w.s.clilocs(hero).includes(1072273), "in place of the engine's own words");
    assert.ok(!w.being(hero).buffs.some((b) => b.icon === 0x402), 'the icon goes with it');
    // Back to Aelorn for the Bulwark Leggings.
    w.talk(hero, w.aelorn);
    assert.match(w.layout(hero), /1077726/, 'its words for it done');
    w.press(hero, ML_BUTTON.complete);
    w.press(hero, ML_BUTTON.acceptReward);
    assert.deepEqual(w.keys(hero), []);
    const pack = [...w.s.world.items.all()].filter((i) => i.data?.kind === 'bulwark leggings');
    assert.equal(pack.length, 1, 'the Bulwark Leggings');
    // Done once.
    setSkill(w.s.world, hero, CHIVALRY, 10);
    w.talk(hero, w.aelorn);
    assert.deepEqual(w.keys(hero), []);
  });

  test('accepted within its area, the apprentice is told at once', async () => {
    const w = await apprentices();
    const hero = w.s.person(1, 'Squire', 310, 310, { [CHIVALRY]: 5 });
    w.go(hero, 310, 310);
    assert.ok(w.apprenticeship().areas().includes('Old Haven Training'));
    w.start(hero, 'cleansing old haven');
    w.s.clock.advance(2100);
    assert.ok(w.s.clilocs(hero).includes(1077720));
    assert.ok(w.being(hero).buffs.some((b) => b.icon === 0x402));
  });
});
