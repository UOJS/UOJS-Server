import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Recipe } from '../src/scripting/index.ts';
import type { DecorationList, Region, SpawnPoint, Teleporter } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { RUNE } from '../src/world/spellbook.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { acidRiver, type MlDungeons } from '../scripts/game/features/ml-dungeons/index.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Mondain's Legacy's dungeons (game/features/ml-dungeons/index.ts), on the game's
 * own maps at their own size with no terrain, with the regions, decoration,
 * teleporters and spawn points of the content folder that they ask for:
 * magic's travel rules in and about them and Heartwood, their ways in and
 * what each asks, the Citadel's secret walls, and the harm of their areas.
 */

const MAGERY = SKILL_NAMES.indexOf('Magery');
const S = { teleport: 22, recall: 32, mark: 45, gate: 52 } as const;
const [FEL, TRAM, ILSH, MALAS, TOKUNO] = [0, 1, 2, 3, 4];

const dungeon = (name: string, map: number, rects: Region['rects']): Region => ({
  name,
  map,
  kind: 'dungeon',
  guarded: false,
  rects,
  since: 'ml',
  type: 'mondain',
});
const area = (
  name: string,
  type: string,
  parent: string,
  map: number,
  rects: Region['rects'],
  z?: Region['z'],
): Region => ({
  name,
  map,
  kind: 'area',
  guarded: false,
  rects,
  since: 'ml',
  type,
  parent,
  ...(z ? { z } : {}),
});

const REGIONS: Region[] = [
  // The areas first, as the extractor gives them.
  area('Crystal Field', 'crystal field', 'Prism of Light', TRAM, [[6506, 83, 7, 7]], { min: -4 }),
  area('Icy River', 'icy river', 'Prism of Light', TRAM, [[6576, 73, 10, 31]], { min: 0 }),
  area('Poisoned Tree', 'poisoned tree', 'Blighted Grove', TRAM, [[6570, 860, 30, 30]], { min: 0 }),
  area('Acid River', 'acid river', 'Palace of Paroxysmus', TRAM, [
    [6214, 340, 11, 4],
    [6490, 505, 5, 5],
  ]),
  area('Paroxysmus Boss Entry', 'paroxysmus boss entry', 'Palace of Paroxysmus', TRAM, [
    [6516, 493, 5, 7],
  ]),
  area('Lost City Entry', 'lost city entry', 'Palace of Paroxysmus', TRAM, [[6316, 472, 8, 8]]),
  area('Twisted Weald Desert', 'twisted weald desert', 'Twisted Weald', ILSH, [
    [2152, 1164, 38, 30],
  ]),
  area('Poisoned Cemetery', 'poisoned cemetery', 'Bedlam', MALAS, [[79, 1663, 15, 22]], { min: 0 }),
  {
    name: 'Heartwood',
    map: TRAM,
    kind: 'town',
    guarded: true,
    rects: [[6911, 255, 257, 257]],
    since: 'ml',
  },
  dungeon('Sanctuary', TRAM, [[6157, 4, 242, 251]]),
  dungeon('Prism of Light', TRAM, [[6400, 0, 221, 255]]),
  dungeon('Blighted Grove', TRAM, [[6440, 820, 160, 150]]),
  dungeon('Palace of Paroxysmus', TRAM, [[6191, 311, 370, 360]]),
  dungeon('Twisted Weald', ILSH, [[2107, 1145, 147, 135]]),
  dungeon('Bedlam', MALAS, [[80, 1590, 130, 100]]),
  dungeon('Labyrinth', MALAS, [[255, 1791, 256, 256]]),
  dungeon('TheCitadel', MALAS, [[65, 1865, 130, 125]]),
];

const list = (
  file: string,
  type: string,
  graphic: number,
  maps: number[],
  spots: DecorationList['spots'],
  params?: DecorationList['params'],
): DecorationList => ({
  file: `Mondain's Legacy/${file}.cfg`,
  maps,
  since: 'ml',
  type,
  graphic,
  spots,
  ...(params ? { params } : {}),
});
const LISTS: DecorationList[] = [
  list('Trammel/Sanctuary', 'SanctuaryTele', 7107, [TRAM], [[766, 1645, 0]]),
  list('Trammel/Prism of Light', 'PrismOfLightTele', 7107, [TRAM], [[3784, 1098, 12]]),
  list('Trammel/Palace of Paroxysmus', 'ParoxysmusTele', 7107, [TRAM], [[5578, 3018, 25]]),
  list('Trammel/Blighted Grove', 'BlightedGroveTele', 7107, [TRAM], [[588, 1638, 0]], {
    PointDest: '(6478, 863, 11)',
  }),
  list('Trammel/Blighted Grove', 'BlightedGroveTreeInTele', 7107, [TRAM], [[6471, 869, 21]], {
    PointDest: '(6574, 889, 0)',
  }),
  list('Ilshenar/Twisted Weald', 'TwistedWealdTele', 7107, [ILSH], [[1450, 1470, -22]]),
  list('Malas/Bedlam', 'BedlamTele', 4685, [MALAS], [[2067, 1371, -75]]),
  list('Malas/Labyrinth', 'LabyrinthTele', 9355, [MALAS], [[1732, 972, -75]]),
  list('Malas/Citadel', 'SecretWall', 10569, [MALAS], [[71, 1890, 0]], {
    ID: '1',
    PointDest: '(72, 1909, 0)',
    MapDest: 'Malas',
  }),
  list('Malas/Citadel', 'SecretSwitch', 4239, [MALAS], [[72, 1889, 10]], {
    Hue: '0x845',
    SecretWall: '1',
  }),
  list('Malas/Citadel', 'SecretWall', 10569, [MALAS], [[73, 1909, 0]], {
    Unlocked: true,
    PointDest: '(72, 1890, 0)',
    MapDest: 'Malas',
  }),
];

const at = (map: number, x: number, y: number, z = 0) => ({ map, x, y, z });
const TELEPORTERS: Teleporter[] = [
  { from: at(TRAM, 766, 1645), to: at(TRAM, 6174, 21), since: 'ml', requires: 'Sanctuary' },
  { from: at(TRAM, 589, 1637), to: at(TRAM, 6575, 888), since: 'ml', requires: 'Blighted Grove' },
];
const point = (
  id: string,
  map: number,
  x: number,
  y: number,
  z: number,
  kind: string,
): SpawnPoint => ({
  id,
  name: id,
  map,
  x,
  y,
  z,
  range: 0,
  max: 1,
  minDelay: 300,
  maxDelay: 600,
  entries: [{ kind, max: 1 }],
  since: 'ml',
});
const SPAWNS: SpawnPoint[] = [
  point('citadel crate', TOKUNO, 1344, 769, 21, 'citadeltele'),
  point('crystal', TRAM, 6509, 87, -4, 'crystalfieldtele'),
];

async function world(era: EraKey = 'ml') {
  const s = scene();
  const maps = [
    { id: FEL, name: 'Felucca', width: 7168, height: 4096 },
    { id: TRAM, name: 'Trammel', width: 7168, height: 4096, trammelRules: true },
    { id: ILSH, name: 'Ilshenar', width: 2304, height: 1600 },
    { id: MALAS, name: 'Malas', width: 2560, height: 2048, since: 'aos' as const },
    { id: TOKUNO, name: 'Tokuno', width: 1448, height: 1448, since: 'se' as const },
  ];
  for (const map of maps) s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
  s.world.content = {
    ...s.world.content,
    regions: REGIONS,
    teleporters: TELEPORTERS,
    spawns: SPAWNS,
    decoration: { lists: LISTS, books: {}, classes: {} },
  };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  // Once every system has started.
  s.clock.advance(100);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const dungeons = (): MlDungeons => s.world.services.get('ml-dungeons') as unknown as MlDungeons;
  /** Someone stepping onto a spot, as the client would have them. */
  const step = (m: Mobile, spot: { map: number; x: number; y: number; z?: number }): void => {
    s.world.relocate(m, { z: 0, ...spot });
    s.scripts.stepped(m);
  };
  const where = (m: Mobile): number[] => [m.map, m.x, m.y];
  const person = (serial: number, spot: { map: number; x: number; y: number; z?: number }) => {
    const m = s.person(serial, `P${serial}`, 10, 10, { [MAGERY]: 100 });
    s.world.relocate(m, { z: 0, ...spot });
    return m;
  };
  /** A rune in someone's pack, marked for a spot. */
  const rune = (m: Mobile, mark: { map: number; x: number; y: number }) => {
    const pack = s.world.items.equippedOn(m.serial, 21);
    const made = s.world.items.create(RUNE, {
      kind: 'container',
      parent: pack?.serial ?? 0,
      x: 1,
      y: 1,
    });
    s.world.items.setData(made, { mark: { z: 0, ...mark } });
    return made;
  };
  /** The thing placed at a spot by the dungeons. */
  const placedAt = (spot: { map: number; x: number; y: number }) =>
    s.world.items.at(spot.map, spot.x, spot.y).find((one) => {
      const props = (one.data as { props?: Record<string, unknown> } | undefined)?.props;
      return props?.['entrance'] !== undefined || props?.['to'] !== undefined;
    });
  const setting = (key: string, value: boolean): void =>
    void s.scripts.setSetting('system:ml-dungeons', key, value);
  /** Has the quest engine say someone holds the quests given. */
  const holding = (keys: string[]): void => {
    const real = s.world.services.get('ml-quests') as Record<string, unknown>;
    s.world.services.set('ml-quests', {
      ...real,
      holds: (_who: Being, key: string) => keys.includes(key),
    });
  };
  return { s, engine, being, dungeons, step, where, person, rune, placedAt, setting, holding };
}

describe("Mondain's Legacy's dungeons", () => {
  test('travel: no Recall, Gate Travel or Mark into or out of its dungeons and Heartwood, and no Teleport within; in Samurai Empire, all of it', async () => {
    const w = await world('ml');
    const { s, engine, being } = w;
    const told = (m: Mobile, spell: number, target?: Parameters<typeof s.cast>[2]): string[] =>
      withLuck(0, () => {
        s.clock.advance(4000);
        return s.cast(m, spell, target);
      });

    // In the Prism of Light: the travel spells are refused as they are begun.
    const mage = w.person(1, at(TRAM, 6450, 100));
    const outside = w.rune(mage, at(TRAM, 1000, 1000));
    assert.ok(
      told(mage, S.recall, outside).includes('You cannot teleport from here to the destination.'),
    );
    assert.ok(
      told(mage, S.gate, outside).includes('You cannot teleport from here to the destination.'),
    );
    assert.ok(told(mage, S.mark, outside).includes('Thy spell doth not appear to work...'));
    assert.equal(
      engine.forbidden('cast', being(mage), 'Sacred Journey'),
      'You cannot teleport from here to the destination.',
    );
    assert.deepEqual(w.where(mage), [TRAM, 6450, 100]);
    // Teleport is begun, but nowhere within is a place to go.
    assert.ok(
      told(mage, S.teleport, { x: 6452, y: 100 }).includes(
        'You cannot teleport from here to the destination.',
      ),
    );
    assert.deepEqual(w.where(mage), [TRAM, 6450, 100]);

    // Staff begin them where they like.
    const gm = w.person(2, at(TRAM, 6450, 101));
    gm.accessLevel = 1;
    assert.equal(engine.forbidden('cast', being(gm), 'Recall'), undefined);

    // From outside: not to a rune in a dungeon, nor in Heartwood.
    s.world.relocate(mage, at(TRAM, 1000, 1000));
    const prism = w.rune(mage, at(TRAM, 6450, 100));
    const heartwood = w.rune(mage, at(TRAM, 7000, 300));
    assert.ok(told(mage, S.recall, prism).includes('You are not allowed to travel there.'));
    assert.ok(told(mage, S.gate, prism).includes('You are not allowed to travel there.'));
    assert.ok(told(mage, S.recall, heartwood).includes('You are not allowed to travel there.'));
    assert.deepEqual(w.where(mage), [TRAM, 1000, 1000]);

    // In Heartwood, a town and no dungeon: nothing out by Recall or Gate Travel, no Mark, no Teleport.
    s.world.relocate(mage, at(TRAM, 7000, 300));
    assert.ok(told(mage, S.recall, outside).includes('Thy spell doth not appear to work...'));
    assert.ok(told(mage, S.gate, outside).includes('Thy spell doth not appear to work...'));
    assert.ok(told(mage, S.mark, outside).includes('Thy spell doth not appear to work...'));
    assert.ok(
      told(mage, S.teleport, { x: 7002, y: 300 }).includes('Thy spell doth not appear to work...'),
    );
    assert.deepEqual(w.where(mage), [TRAM, 7000, 300]);

    // Teleporting out of a dungeon is allowed: from within to a spot outside it.
    s.world.relocate(mage, at(TRAM, 6450, 253));
    told(mage, S.teleport, { x: 6450, y: 257 });
    assert.deepEqual(w.where(mage), [TRAM, 6450, 257]);

    // Samurai Empire: none of these places is there, and every spell goes.
    const se = await world('se');
    const other = se.person(1, at(TRAM, 6450, 100));
    assert.equal(se.engine.placeAt(at(TRAM, 6450, 100)), undefined);
    const away = se.rune(other, at(TRAM, 1000, 1000));
    withLuck(0, () => se.s.cast(other, S.recall, away));
    assert.deepEqual(se.where(other), [TRAM, 1000, 1000]);
    se.s.world.relocate(other, at(TRAM, 7000, 300));
    se.s.clock.advance(4000);
    withLuck(0, () => se.s.cast(other, S.recall, away));
    assert.deepEqual(se.where(other), [TRAM, 1000, 1000], 'out of what is Heartwood later');
    const into = se.rune(other, at(TRAM, 6450, 100));
    se.s.clock.advance(4000);
    withLuck(0, () => se.s.cast(other, S.recall, into));
    assert.deepEqual(se.where(other), [TRAM, 6450, 100], 'into what is the Prism later');
  });

  test("before Mondain's Legacy: no dungeons' system, regions or ways in", async () => {
    const { s, engine, step, where, person } = await world('se');
    assert.equal(s.world.services.get('ml-dungeons'), undefined);
    assert.equal(engine.placeAt(at(TRAM, 6174, 21)), undefined);
    assert.deepEqual(engine.areasAt(at(ILSH, 2160, 1170)), []);
    const m = person(1, at(TRAM, 700, 1600));
    step(m, at(TRAM, 766, 1645));
    assert.deepEqual(where(m), [TRAM, 766, 1645], "Sanctuary's stairs do nothing");
  });

  test('the ways in are placed from the content, once, over none of the teleporters, and taken away', async () => {
    const { dungeons, placedAt, s } = await world();
    const made = dungeons().generate();
    // The lists' spots, but the Sanctuary's left to its stairs, and the Citadel's crate.
    assert.equal(made, 11);
    assert.equal(placedAt(at(TRAM, 766, 1645)), undefined, "Sanctuary's stairs are its way in");
    assert.ok(placedAt(at(TOKUNO, 1344, 769)), "the Citadel's crate on Tokuno");
    assert.equal(dungeons().generate(), 0, 'nothing twice');
    const status = dungeons().status();
    assert.equal(status.placed, 11);
    assert.deepEqual(
      status.dungeons.map((one) => [one.key, one.open, one.entrances, one.teleporters]),
      [
        ['sanctuary', true, 0, 1],
        ['paintedCaves', true, 0, 0],
        ['prismOfLight', true, 1, 0],
        ['paroxysmus', true, 1, 0],
        ['blightedGrove', true, 1, 1],
        ['bedlam', true, 1, 0],
        ['citadel', true, 1, 0],
        ['labyrinth', true, 1, 0],
        ['twistedWeald', true, 1, 0],
      ],
    );
    assert.deepEqual([status.walls, status.switches], [2, 1]);
    assert.ok(s.events.some((e) => e.type === 'ml-dungeons.placed'));
    assert.equal(dungeons().remove(), 11);
    assert.equal(dungeons().status().placed, 0);
  });

  test('each way in, with and without what it asks; shut, only staff pass', async () => {
    const w = await world();
    const { s, being, dungeons, step, where, person, placedAt, setting, holding } = w;
    dungeons().generate();
    const m = person(1, at(TRAM, 3780, 1090));
    const clilocs = (): number[] => s.clilocs(m);
    const last = (): number | undefined => clilocs().at(-1);

    // Prism of Light: a ticket in the pack.
    step(m, at(TRAM, 3784, 1098, 12));
    assert.equal(last(), 1074277);
    assert.deepEqual(where(m), [TRAM, 3784, 1098]);
    const ticket = being(m).give('prism of light admission ticket');
    assert.ok(ticket);
    assert.equal(ticket.data['blessed'], true);
    step(m, at(TRAM, 3784, 1098, 12));
    assert.deepEqual(where(m), [TRAM, 6474, 188]);
    // The ticket takes them out again; used outside, it says so.
    s.scripts.use(m, s.world.items.get(ticket.serial)!);
    assert.deepEqual(where(m), [TRAM, 3785, 1107]);
    s.scripts.use(m, s.world.items.get(ticket.serial)!);
    assert.equal(last(), 1074840);

    // The Palace: a rope, which three times in ten is lost.
    step(m, at(TRAM, 5578, 3018, 25));
    assert.equal(last(), 1074272);
    const rope = being(m).give('magical rope');
    assert.ok(rope);
    withLuck(0.5, () => step(m, at(TRAM, 5578, 3018, 25)));
    assert.deepEqual([where(m), last(), rope.exists], [[TRAM, 6222, 335], 1075098, true]);
    withLuck(0.1, () => step(m, at(TRAM, 5578, 3018, 25)));
    assert.deepEqual([where(m), last(), rope.exists], [[TRAM, 6222, 335], 1075097, false]);

    // Blighted Grove: a bone machete, which four times in ten snaps, by either way in.
    step(m, at(TRAM, 588, 1638));
    assert.equal(last(), 1074275);
    step(m, at(TRAM, 589, 1637));
    assert.deepEqual([where(m), last()], [[TRAM, 589, 1637], 1074275]);
    const machete = being(m).give('bone machete');
    assert.ok(machete);
    const hits = Number(machete.data['hits']);
    assert.ok(hits >= 1 && hits <= 3 && machete.data['maxHits'] === hits);
    withLuck(0.5, () => step(m, at(TRAM, 588, 1638)));
    assert.deepEqual([where(m), last(), machete.exists], [[TRAM, 6478, 863], 1075008, true]);
    withLuck(0.7, () => step(m, at(TRAM, 589, 1637)));
    assert.deepEqual([where(m), last(), machete.exists], [[TRAM, 6575, 888], 1075007, false]);
    // Within, the tree's hole asks nothing.
    step(m, at(TRAM, 6471, 869, 21));
    assert.deepEqual([where(m), last()], [[TRAM, 6574, 889], 1074162]);

    // The Twisted Weald: the Dreadhorn quest under way.
    step(m, at(ILSH, 1450, 1470, -22));
    assert.deepEqual([where(m), last()], [[ILSH, 1450, 1470], 1074274]);
    holding(['dreadhorn']);
    step(m, at(ILSH, 1450, 1470, -22));
    assert.deepEqual(where(m), [ILSH, 2189, 1253]);

    // Bedlam's iron maiden: accepted "Not Quite That Easy".
    s.world.relocate(m, { ...at(MALAS, 2067, 1372), z: -75 });
    const maiden = placedAt(at(MALAS, 2067, 1371));
    assert.ok(maiden);
    s.scripts.use(m, maiden);
    assert.deepEqual([where(m), last()], [[MALAS, 2067, 1372], 1074276]);
    being(m).save('bedlam', true);
    s.scripts.use(m, maiden);
    assert.deepEqual(where(m), [MALAS, 121, 1682]);

    // The Citadel's crate, on Tokuno: Sarakki's quests under way.
    s.world.relocate(m, at(TOKUNO, 1344, 770, 21));
    const crate = placedAt(at(TOKUNO, 1344, 769));
    assert.ok(crate);
    s.scripts.use(m, crate);
    assert.deepEqual([where(m), last()], [[TOKUNO, 1344, 770], 1074278]);
    holding(['evidence']);
    s.scripts.use(m, crate);
    assert.deepEqual(where(m), [MALAS, 107, 1883]);

    // The Labyrinth's teleporter, used within two tiles.
    const labyrinth = placedAt(at(MALAS, 1732, 972));
    assert.ok(labyrinth);
    s.world.relocate(m, { ...at(MALAS, 1732, 975), z: -75 });
    s.scripts.use(m, labyrinth);
    assert.deepEqual(where(m), [MALAS, 1732, 975], 'three tiles off');
    s.world.relocate(m, { ...at(MALAS, 1732, 974), z: -75 });
    s.scripts.use(m, labyrinth);
    assert.deepEqual(where(m), [MALAS, 330, 1973]);

    // Sanctuary's stairs, the world's teleporter: open, then shut but to staff.
    step(m, at(TRAM, 766, 1645));
    assert.deepEqual(where(m), [TRAM, 6174, 21]);
    setting('sanctuary', false);
    step(m, at(TRAM, 766, 1645));
    assert.deepEqual([where(m), last()], [[TRAM, 766, 1645], 1042753]);
    setting('labyrinth', false);
    s.world.relocate(m, { ...at(MALAS, 1732, 973), z: -75 });
    s.scripts.use(m, labyrinth);
    assert.deepEqual([where(m), last()], [[MALAS, 1732, 973], 1042753]);
    assert.equal(dungeons().isOpen('Labyrinth'), false);
    assert.equal(
      dungeons()
        .status()
        .dungeons.find((one) => one.key === 'labyrinth')?.open,
      false,
    );
  });

  test("the Prism's ticket, dropped, is destroyed and takes its holder out", async () => {
    const { s, being, person, where } = await world();
    const m = person(1, at(TRAM, 6450, 100));
    const ticket = being(m).give('prism of light admission ticket');
    assert.ok(ticket);
    assert.equal(s.scripts.engine.forbidden('drop', being(m), ticket), 'You destroyed the item.');
    assert.deepEqual(where(m), [TRAM, 3785, 1107]);
    s.clock.advance(100);
    assert.equal(ticket.exists, false);
  });

  test("the Citadel's secret walls: one locked until its switch is thrown, ten seconds; the other always open", async () => {
    const { s, dungeons, person, where, placedAt } = await world();
    dungeons().generate();
    const m = person(1, at(MALAS, 71, 1891));
    const wall = placedAt(at(MALAS, 71, 1890))!;
    const sw = s.world.items.at(MALAS, 72, 1889)[0]!;
    assert.ok(wall && sw);
    assert.equal(sw.hue, 0x845);
    s.scripts.use(m, wall);
    assert.deepEqual([where(m), s.clilocs(m).at(-1)], [[MALAS, 71, 1891], 502684]);
    withLuck(0.9, () => s.scripts.use(m, sw));
    assert.equal(s.clilocs(m).at(-1), 1072739);
    assert.equal(s.world.items.get(sw.serial)?.itemId, 4240);
    s.scripts.use(m, wall);
    assert.deepEqual([where(m), s.clilocs(m).at(-1)], [[MALAS, 72, 1909], 1072790]);
    // The way back is never locked.
    s.scripts.use(m, placedAt(at(MALAS, 73, 1909))!);
    assert.deepEqual(where(m), [MALAS, 72, 1890]);
    // Ten seconds on, the switch is back and the wall locked.
    s.clock.advance(10_500);
    assert.equal(s.world.items.get(sw.serial)?.itemId, 4239);
    s.scripts.use(m, wall);
    assert.deepEqual(where(m), [MALAS, 72, 1890]);
    assert.equal(s.clilocs(m).at(-1), 502684);
  });

  test("the travel spells' start-of-cast refusal and the areas' harm leave staff alone", async () => {
    const { s, engine, being, person } = await world();
    const gm = person(1, at(TRAM, 6508, 85));
    gm.accessLevel = 1;
    assert.ok(being(gm).isStaff, 'a game master');
    assert.equal(engine.forbidden('cast', being(gm), 'Recall'), undefined);
    const hits = gm.hits;
    s.scripts.stepped(gm);
    s.clock.advance(3000);
    assert.equal(gm.hits, hits);
  });

  test('the crystal field: its wind as one comes in, then 2 to 7 energy harm a second', async () => {
    const { s, person, step } = await world();
    const m = person(1, at(TRAM, 6500, 85));
    m.hits = m.hitsMax;
    step(m, at(TRAM, 6508, 85));
    assert.ok(s.clilocs(m).includes(1072396));
    const before = m.hits;
    withLuck(0, () => s.clock.advance(1100));
    assert.equal(before - m.hits, 2);
    withLuck(0.99, () => s.clock.advance(1000));
    assert.equal(before - m.hits, 2 + 7);
    // Out of it, no more.
    step(m, at(TRAM, 6500, 85));
    const after = m.hits;
    s.clock.advance(3000);
    assert.ok(m.hits >= after);
  });

  test('the acid river: deeper to the east and south, and past 6484, 500 it kills', async () => {
    assert.deepEqual(acidRiver(6214, 340), { harm: 3 + 3, says: 1074565 });
    assert.deepEqual(acidRiver(6290, 420), { harm: 9 + 9, says: 1074566 });
    assert.deepEqual(acidRiver(6400, 500), { harm: 14 + 13, says: 1074567 });
    assert.deepEqual(acidRiver(6485, 501), { kills: true });
    assert.deepEqual(acidRiver(6484, 600), { harm: 16 + 16, says: 1074567 }, 'not past it in x');

    const { s, person, step } = await world();
    const m = person(1, at(TRAM, 6210, 341));
    m.hits = m.hitsMax;
    step(m, at(TRAM, 6216, 341));
    const before = m.hits;
    s.clock.advance(1500);
    assert.equal(m.hits, before, 'every two seconds');
    s.clock.advance(600);
    assert.equal(before - m.hits, 4 + 3);
    assert.equal(s.clilocs(m).at(-1), 1074565);
    step(m, at(TRAM, 6492, 507));
    s.clock.advance(2100);
    assert.equal(s.scripts.being(m).dead, true);
  });

  test("the Paroxysmus boss's lair: swept away and killed without the ointment; with it, told, until it wears off", async () => {
    const { s, person, step, where } = await world();
    const m = person(1, at(TRAM, 6510, 495));
    step(m, at(TRAM, 6517, 495));
    assert.deepEqual(where(m), [TRAM, 6537, 506]);
    assert.equal(s.scripts.being(m).dead, true);

    let anointed = true;
    s.world.services.set('peerless', { ointment: () => anointed });
    const other = person(2, at(TRAM, 6510, 495));
    step(other, at(TRAM, 6517, 495));
    assert.deepEqual([where(other), s.clilocs(other).at(-1)], [[TRAM, 6517, 495], 1074604]);
    s.clock.advance(4100);
    assert.equal(s.scripts.being(other).dead, false);
    anointed = false;
    s.clock.advance(2100);
    assert.deepEqual(where(other), [TRAM, 6537, 506]);
    assert.equal(s.scripts.being(other).dead, true);
  });

  test("the Twisted Weald's desert: a walk in it, a run out of it, and a walk again at login", async () => {
    const { s, being, person, step } = await world();
    const m = person(1, at(ILSH, 2140, 1170));
    step(m, at(ILSH, 2160, 1170));
    assert.equal(being(m).speed, 'walk');
    step(m, at(ILSH, 2145, 1170));
    assert.equal(being(m).speed, 'normal');
    // Back in, then into the game again there.
    s.world.relocate(m, at(ILSH, 2160, 1170));
    s.world.events.emit('player.enter', { serial: m.serial, name: m.name });
    s.clock.advance(100);
    assert.equal(being(m).speed, 'walk');
    // One in an animal form is left alone.
    const ninja = person(2, at(ILSH, 2140, 1170));
    being(ninja).save('animalForm', { index: 0, body: 0xd9, hue: 0 });
    being(ninja).setSpeed('mount');
    step(ninja, at(ILSH, 2160, 1170));
    assert.equal(being(ninja).speed, 'mount');
  });

  test("a smith's recipe for the bone machete, from Mondain's Legacy on, which Jamal teaches (or its recipe scroll)", async () => {
    const { s, being, person } = await world();
    // The content folder's recipe, of the scroll 336 (ml-recipes.test.ts has the rest of it).
    s.world.content = {
      ...s.world.content,
      crafts: {
        ...s.world.content.crafts,
        Blacksmithy: {
          skill: SKILL_NAMES.indexOf('Blacksmithy'),
          chanceAtMin: 0,
          recipes: [
            {
              label: 'bone machete',
              graphic: 0x2d35,
              group: 'Bladed',
              skill: [45, 95],
              needs: [{ label: 'ingots', graphics: [0x1bf2], amount: 20 }],
              since: 'ml',
              recipe: 336,
            },
          ],
        },
      },
    };
    const crafting = s.world.services.get('crafting') as unknown as {
      recipes(trade: string): readonly Recipe[];
      knows(by: Being, recipe: Recipe): boolean;
    };
    const machete = crafting.recipes('Blacksmithy').find((one) => one.label === 'bone machete');
    assert.ok(machete);
    const smith = person(1, at(FEL, 30, 30));
    assert.equal(crafting.knows(being(smith), machete), false);
    // Learnt as Jamal teaches it, at the end of "Eureka!".
    being(smith).save('recipes', ['bone machete']);
    assert.equal(crafting.knows(being(smith), machete), true);
  });
});
