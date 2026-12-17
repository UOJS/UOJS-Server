import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import type { Region } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { TileMatrix } from '../src/world/tile-matrix.ts';
import { ML_QUESTERS, ML_QUESTS } from '../scripts/game/quests/_ml-quests.ts';
import { ALTARS, WALLS } from '../scripts/game/features/shame/_data.ts';
import {
  BEDROLLS,
  CELL,
  HOT_CHESTS,
  MAZE_WALLS,
  STEALABLES,
} from '../scripts/game/features/wrong/_data.ts';
import {
  REWARDS,
  battlePoints,
  stageOf,
  waveSize,
} from '../scripts/game/features/void-pool/_data.ts';
import type { Shame } from '../scripts/game/features/shame/index.ts';
import type { VoidPool } from '../scripts/game/features/void-pool/index.ts';
import type { Wrong } from '../scripts/game/features/wrong/index.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { GRASS, SIZE, WATER, testTerrain } from './support/terrain.ts';

/**
 * High Seas' revamped dungeons (part 7a): Shame (Publish 73), with its
 * crystals, Guardian's Altars, cave troll walls and mages; Wrong (Publish 74),
 * with its prison, jailor, treasure room, bedrolls, prisoners and stealables;
 * and Covetous with the Void Pool (Publish 76), its battles, points, Vela's
 * rewards, Cora and the third level, and the rewards' ways.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [FEL, TRAM] = [0, 1];

const dungeon = (name: string, map: number, rects: Region['rects']): Region => ({
  name,
  map,
  kind: 'dungeon',
  guarded: false,
  rects,
});
const REGIONS: Region[] = [FEL, TRAM].flatMap((map) => [
  dungeon('Shame', map, [
    [5377, 2, 257, 260],
    [5635, 2, 260, 124],
  ]),
  dungeon('Wrong', map, [[5633, 511, 253, 510]]),
  dungeon('Covetous', map, [
    [5376, 1793, 201, 255],
    [5576, 1791, 57, 257],
  ]),
]);

/** The creatures of these dungeons, from the bestiary. */
const CREATURES = new Set([
  'mudpie',
  'quartzelemental',
  'flameelemental',
  'windelemental',
  'cavetroll',
  'chaosvortex',
  'burningmage',
  'crazedmage',
  'corruptedmage',
  'vilemage',
  'demonicjailor',
  'brigandcannibal',
  'wrongprisoner',
  'fezzik',
  'gooeymaggots',
  'corathesorceress',
  'velathesorceress',
  'daemonmongbat',
  'gargoyleassassin',
  'covetousdoppleganger',
  'lesseroni',
  'covetousfiredaemon',
  'lizardmanwitchdoctor',
  'orcfootsoldier',
  'ratmanassassin',
  'ogrebonecrusher',
  'titanrockhunter',
  'angeredspirit',
  'boneswordslinger',
  'vilecadaver',
  'diseasedlich',
  'covetousrevenant',
  'waralligator',
  'magmalizard',
  'viciousdrake',
  'corruptedwyvern',
  'covetouswyrm',
  'covetousearthelemental',
  'covetouswaterelemental',
  'vortexelemental',
  'searingelemental',
  'venomelemental',
]);
const BESTIARY = await bestiary();

const MAPS = [
  { id: FEL, name: 'Felucca', width: 7168, height: 4096 },
  { id: TRAM, name: 'Trammel', width: 7168, height: 4096, trammelRules: true },
].map((map) => ({ ...map, fileIndex: map.id }));

async function world(era: EraKey = 'hs') {
  // The maps given to the scene, so that a restart has them too.
  const s = scene(MAPS);
  for (const kind of BESTIARY) if (CREATURES.has(kind.key)) s.scripts.builtin(kind);
  for (const map of MAPS) s.world.maps.set(map.id, { ...map, tiles: undefined });
  s.world.content = { ...s.world.content, regions: REGIONS };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  // What this part brings reads without a fault (another part's work in progress is its own).
  assert.deepEqual(
    s.scripts.errors.filter((error) =>
      /shame|wrong|void|covetous|fezzik|maggot|cora|vela|jailor|cannibal|prisoner|mage|gathering|fishing|thievery|addons|world-spawns|tooltips|loot/.test(
        error.where,
      ),
    ),
    [],
  );
  s.clock.advance(100);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const person = (
    serial: number,
    spot: { map: number; x: number; y: number; z?: number },
    skills: Record<number, number> = {},
  ): Mobile => {
    const m = s.person(serial, `P${serial}`, 10, 10, skills);
    s.world.relocate(m, { z: 0, ...spot });
    return m;
  };
  const step = (m: Mobile, spot: { map: number; x: number; y: number; z?: number }): void => {
    s.world.relocate(m, { z: 0, ...spot });
    s.scripts.stepped(m);
  };
  const pack = (m: Mobile): Thing[] => being(m).pack?.contents() ?? [];
  const kindIn = (m: Mobile, kind: string): Thing | undefined =>
    pack(m).find((thing) => thing.kind === kind);
  const make = (
    kind: string,
    spot: { map: number; x: number; y: number; z?: number },
  ): Creature => {
    const made = engine.makeCreature(kind, { z: 0, ...spot }, 5);
    assert.ok(made, `no ${kind}`);
    return made;
  };
  return { s, engine, being, service, person, step, pack, kindIn, make };
}

// ---- Shame ---------------------------------------------------------------------------------------

describe("Shame's revamp (Publish 73)", () => {
  test('a crystal of Shame used from the pack becomes its points', async () => {
    const w = await world();
    const shame = w.service<Shame>('shame');
    const m = w.person(1, { map: FEL, x: 5400, y: 40 });
    const crystal = w.being(m).pack!.add('shame crystal', 1)!;
    w.s.scripts.use(m, w.s.world.items.get(crystal.serial)!);
    assert.equal(shame.points(w.being(m)), 1);
    assert.ok(!crystal.exists);
    assert.ok(w.s.clilocs(m).includes(1151634));
    assert.ok(w.s.events.some((e) => e.type === 'shame.crystals'));
  });

  test("a Guardian's Altar calls its guardian for the points, which only its summoner may fight until the last ten minutes", async () => {
    const w = await world();
    const shame = w.service<Shame>('shame');
    assert.ok(shame.place() > 0);
    const def = ALTARS[0]!;
    const altar = w.s.world.items
      .at(FEL, def.at.x, def.at.y)
      .map((item) => w.s.scripts.thing(item))
      .find((thing) => thing.kind === 'guardians altar');
    assert.ok(altar, 'the altar stands');
    const m = w.person(1, { map: FEL, x: def.at.x + 1, y: def.at.y });
    const other = w.person(2, { map: FEL, x: def.at.x + 2, y: def.at.y });
    // Too few points.
    shame.useAltar(altar, w.being(m));
    assert.ok(w.s.clilocs(m).includes(1151623));
    shame.addPoints(w.being(m), 12);
    shame.useAltar(altar, w.being(m));
    assert.ok(w.s.clilocs(m).includes(1151620));
    assert.equal(shame.points(w.being(m)), 2);
    const guardian = w.engine
      .creatures()
      .find((one) => one.kind === 'quartzelemental' && one.data['shameAltar'] !== undefined);
    assert.ok(guardian, 'the guardian came');
    assert.equal(guardian.x, def.spawn.x);
    assert.equal(w.engine.nameParts(guardian).after, 'the guardian');
    // Once at a time.
    shame.addPoints(w.being(m), 10);
    shame.useAltar(altar, w.being(m));
    assert.ok(w.s.clilocs(m).includes(1151621));
    // Only the summoner may harm it, until the last ten minutes of the hour.
    assert.equal(w.engine.adjusted('harm', guardian, w.being(other), 50), 0);
    assert.ok(w.s.clilocs(other).includes(1151633));
    assert.equal(w.engine.adjusted('harm', guardian, w.being(m), 50), 50);
    w.s.clock.advance(51 * 60_000);
    assert.equal(w.engine.adjusted('harm', guardian, w.being(other), 50), 50);
  });

  test('slain, a guardian leaves three to five crystals and its part, and the altar rests ten minutes; unslain in the hour it is gone', async () => {
    const w = await world();
    const shame = w.service<Shame>('shame');
    shame.place();
    const def = ALTARS[1]!;
    const altar = w.s.world.items
      .at(FEL, def.at.x, def.at.y)
      .map((item) => w.s.scripts.thing(item))
      .find((thing) => thing.kind === 'guardians altar')!;
    const m = w.person(1, { map: FEL, x: def.at.x, y: def.at.y + 1 });
    shame.addPoints(w.being(m), 100);
    shame.useAltar(altar, w.being(m));
    const guardian = w.engine.creatures().find((one) => one.kind === 'flameelemental')!;
    assert.ok(guardian);
    const corpse = w.being(m).drop(0x0e75, 1)!;
    withLuck(0.99, () => shame.died(guardian, corpse));
    const crystals = corpse.contents().filter((thing) => thing.kind === 'shame crystal');
    assert.equal(
      crystals.reduce((sum, one) => sum + one.amount, 0),
      5,
    );
    // Felucca: the part always.
    assert.ok(corpse.contents().some((thing) => thing.kind === 'corrosive ash'));
    w.engine.remove(guardian);
    shame.useAltar(altar, w.being(m));
    assert.ok(w.s.clilocs(m).includes(1151622));
    w.s.clock.advance(10 * 60_000 + 1000);
    shame.useAltar(altar, w.being(m));
    const next = w.engine.creatures().find((one) => one.kind === 'flameelemental' && !one.dead)!;
    assert.ok(next, 'called again after the rest');
    w.s.clock.advance(61 * 60_000);
    assert.ok(next.gone, 'gone when the hour is up');
    assert.ok(w.s.clilocs(m).includes(1151628));
    // A flame elemental the spawns raise is no guardian, and leaves nothing of that: only, as Shame's other
    // creatures, a crystal by its chance.
    const plain = w.make('flameelemental', { map: FEL, x: 5500, y: 140 });
    const body = w.being(m).drop(0x0e75, 1)!;
    withLuck(0, () => shame.died(plain, body));
    assert.deepEqual(
      body.contents().map((thing) => [thing.kind, thing.amount]),
      [['shame crystal', 1]],
    );
  });

  test('the creatures of Shame leave its crystals by their chances, only in Shame', async () => {
    const w = await world();
    const shame = w.service<Shame>('shame');
    const m = w.person(1, { map: FEL, x: 5420, y: 20 });
    const inside = w.make('mudpie', { map: FEL, x: 5420, y: 21 });
    const there = w.being(m).drop(0x0e75, 1)!;
    withLuck(0.04, () => shame.died(inside, there));
    assert.equal(there.contents().filter((one) => one.kind === 'shame crystal').length, 1);
    const n = w.person(2, { map: FEL, x: 100, y: 100 });
    const outside = w.make('mudpie', { map: FEL, x: 100, y: 101 });
    const away = w.being(n).drop(0x0e75, 1)!;
    withLuck(0.04, () => shame.died(outside, away));
    assert.equal(away.contents().length, 0);
    // The burning mage's four, a third of the time.
    const mage = w.make('burningmage', { map: FEL, x: 5420, y: 23 });
    const box = w.being(m).drop(0x0e75, 1)!;
    withLuck(0.3, () => shame.died(mage, box));
    assert.equal(
      box
        .contents()
        .filter((one) => one.kind === 'shame crystal')
        .reduce((sum, one) => sum + one.amount, 0),
      4,
    );
    assert.match(mage.name, /the burning$/);
  });

  test('a cave troll keeps its wall: standing, it bars the way in and lets the deeper side through; slain, it falls for two minutes', async () => {
    const w = await world();
    const shame = w.service<Shame>('shame');
    shame.place();
    w.s.clock.advance(6000);
    const wall = WALLS[0]!;
    const [px, py, pz] = wall.pieces[0]!;
    assert.ok(
      w.s.world.items.at(FEL, px, py).some((item) => item.itemId === wall.graphic),
      'a piece stands',
    );
    const troll = w.engine
      .creatures()
      .find((one) => one.kind === 'cavetroll' && one.data['shameWall'] === '0:0');
    assert.ok(troll, 'its troll stands');
    const m = w.person(1, { map: FEL, x: px, y: py + 2 });
    assert.ok(w.engine.forbidden('step', w.being(m), { map: FEL, x: px, y: py, z: pz }));
    // From the deeper side, through.
    const [from, to] = wall.through[0]!;
    w.step(m, { map: FEL, x: from[0], y: from[1], z: from[2] });
    assert.deepEqual([m.x, m.y], [to[0], to[1]]);
    assert.ok(w.s.clilocs(m).includes(1072790));
    // The troll slain: the wall falls.
    troll.slay();
    w.s.clock.advance(100);
    assert.ok(!w.s.world.items.at(FEL, px, py).some((item) => item.itemId === wall.graphic));
    assert.equal(
      w.engine.forbidden('step', w.being(m), { map: FEL, x: px, y: py, z: pz }),
      undefined,
    );
    assert.ok(w.s.events.some((e) => e.type === 'shame.wall'));
    w.s.clock.advance(125_000);
    assert.ok(w.s.world.items.at(FEL, px, py).some((item) => item.itemId === wall.graphic));
    assert.ok(
      w.engine
        .creatures()
        .some((one) => one.kind === 'cavetroll' && one.data['shameWall'] === '0:0' && !one.dead),
    );
  });

  test('after a restart each wall has its one troll, and a fallen wall still lies down; a called guardian keeps its summoner and its hour', async () => {
    const w = await world();
    const shame = w.service<Shame>('shame');
    shame.place();
    w.s.clock.advance(6000);
    const trolls = (engine: typeof w.engine) =>
      engine
        .creatures()
        .filter((one) => one.kind === 'cavetroll' && typeof one.data['shameWall'] === 'string');
    const before = trolls(w.engine)
      .map((one) => one.serial)
      .sort();
    assert.ok(before.length > 0);
    // The first wall's troll slain: its wall lies down two minutes.
    const first = trolls(w.engine).find((one) => one.data['shameWall'] === '0:0')!;
    first.slay();
    w.s.clock.advance(100);
    // A guardian called.
    const def = ALTARS[0]!;
    const altar = w.s.world.items
      .at(FEL, def.at.x, def.at.y)
      .map((item) => w.s.scripts.thing(item))
      .find((thing) => thing.kind === 'guardians altar')!;
    const m = w.person(1, { map: FEL, x: def.at.x + 1, y: def.at.y });
    shame.addPoints(w.being(m), 12);
    shame.useAltar(altar, w.being(m));
    const guardian = w.engine.creatures().find((one) => one.data['shameAltar'] !== undefined)!;
    assert.ok(guardian);

    const again = w.s.restart();
    await again.scripts.load(null);
    const engine = again.scripts.engine;
    again.clock.advance(6000);
    assert.deepEqual(
      trolls(engine)
        .filter((one) => !one.dead)
        .map((one) => one.serial)
        .sort(),
      before.filter((serial) => serial !== first.serial).sort(),
      'the trolls that stood, none doubled, and none yet for the fallen wall',
    );
    const [px, py] = WALLS[0]!.pieces[0]!;
    assert.ok(
      !again.world.items.at(FEL, px, py).some((item) => item.itemId === WALLS[0]!.graphic),
      'the fallen wall still down',
    );
    // A troll of a wall slain still brings its wall down.
    const second = trolls(engine).find((one) => one.data['shameWall'] === '0:1')!;
    assert.ok(second);
    second.slay();
    again.clock.advance(100);
    assert.ok(
      again.events.some((e) => e.type === 'shame.wall'),
      'its wall falls',
    );
    // The guardian: only its summoner may harm it, and it is gone when its hour is up.
    const back = engine.creatures().find((one) => one.serial === guardian.serial)!;
    assert.ok(back, 'the guardian is back');
    const other = again.person(2, 'Other', 10, 10);
    assert.equal(engine.adjusted('harm', back, again.scripts.being(other), 50), 0);
    again.clock.advance(61 * 60_000);
    assert.ok(back.gone, 'gone when the hour is up');
  });

  test('a ghost too is let through a standing wall from the deeper side', async () => {
    const w = await world();
    const shame = w.service<Shame>('shame');
    shame.place();
    w.s.clock.advance(6000);
    const [from, to] = WALLS[0]!.through[0]!;
    const m = w.person(1, { map: FEL, x: from[0], y: from[1] - 3 });
    w.being(m).slay();
    assert.ok(w.being(m).dead);
    w.step(m, { map: FEL, x: from[0], y: from[1], z: from[2] });
    assert.deepEqual([m.x, m.y], [to[0], to[1]]);
  });

  test("a burning mage's mana taints whoever casts on it; the vortices take half from pets", async () => {
    const w = await world();
    const m = w.person(1, { map: FEL, x: 5440, y: 186 });
    const mage = w.make('burningmage', { map: FEL, x: 5441, y: 186 });
    m.mana = 100;
    withLuck(0.1, () => w.engine.adjusted('spellDamage', w.being(m), mage, 20));
    assert.ok(w.s.clilocs(m).includes(1151482));
    withLuck(0.9, () => w.s.clock.advance(1600));
    assert.ok(w.s.clilocs(m).includes(1151484));
    assert.ok(m.mana <= 70);
    withLuck(0.1, () => w.s.clock.advance(1600));
    assert.ok(w.s.clilocs(m).includes(1151483), 'the taint lifts');
    const vortex = w.make('chaosvortex', { map: FEL, x: 5442, y: 186 });
    const pet = w.make('cavetroll', { map: FEL, x: 5443, y: 186 });
    pet.setMaster(w.being(m));
    assert.equal(w.engine.adjusted('harm', vortex, pet, 40), 20);
    assert.equal(w.engine.adjusted('harm', vortex, w.being(m), 40), 40);
  });

  test('the three parts form the Whetstone of Enervation, which takes Damage Increase from an exceptional weapon', async () => {
    const w = await world();
    const m = w.person(1, { map: FEL, x: 1000, y: 1000 });
    const me = w.being(m);
    const grit = me.pack!.add('quartz grit', 1)!;
    w.s.scripts.use(m, w.s.world.items.get(grit.serial)!);
    assert.ok(w.s.clilocs(m).includes(1151813), 'a part missing');
    me.pack!.add('corrosive ash', 1);
    me.pack!.add('cursed oilstone', 1);
    w.s.scripts.use(m, w.s.world.items.get(grit.serial)!);
    assert.ok(w.s.clilocs(m).includes(1151812));
    const stone = w.kindIn(m, 'whetstone of enervation');
    assert.ok(stone);
    assert.equal(w.kindIn(m, 'cursed oilstone'), undefined);
    const sword = me.pack!.add(0x13ff, 1)!;
    sword.set('quality', 'exceptional');
    sword.set('properties', { damageIncrease: 30, hitChance: 5 });
    w.s.scripts.use(m, w.s.world.items.get(stone.serial)!);
    w.s.pick(m, w.s.world.items.get(sword.serial)!);
    assert.ok(w.s.clilocs(m).includes(1151814));
    assert.deepEqual(sword.data['properties'], { hitChance: 5 });
    assert.ok(!stone.exists);
  });

  test('nothing of it before High Seas', async () => {
    const w = await world('sa');
    assert.equal(w.s.world.services.get('shame'), undefined);
    assert.equal(w.s.world.services.get('wrong'), undefined);
    assert.equal(w.s.world.services.get('void-pool'), undefined);
  });
});

// ---- Wrong ---------------------------------------------------------------------------------------

describe("Wrong's revamp (Publish 74)", () => {
  test('placed: the maze, doors, cell, treasure room, bedrolls and stealables on both facets', async () => {
    const w = await world();
    const wrong = w.service<Wrong>('wrong');
    assert.ok(wrong.place() > 0);
    const status = wrong.status() as {
      facets: {
        mazeWalls: number;
        doors: number;
        chests: number;
        chestsLocked: number;
        hotItems: number;
        bedrolls: number;
      }[];
      stealables: { standing: boolean }[];
    };
    const walls = MAZE_WALLS.reduce((sum, [, spots]) => sum + spots.length, 0);
    for (const facet of status.facets) {
      assert.equal(facet.mazeWalls, walls);
      assert.equal(facet.chests, HOT_CHESTS.length);
      assert.equal(facet.chestsLocked, HOT_CHESTS.length);
      assert.ok(facet.hotItems >= HOT_CHESTS.length * 2);
      assert.equal(facet.bedrolls, BEDROLLS.length);
      assert.ok(facet.doors > 0);
    }
    assert.equal(status.stealables.length, STEALABLES.length * 2);
    assert.ok(status.stealables.every((one) => one.standing));
    // The chests' magic things are the treasure room's: coloured, bound to their chest.
    const [cx, cy] = HOT_CHESTS[0]!;
    const chest = w.s.world.items
      .at(FEL, cx, cy)
      .map((item) => w.s.scripts.thing(item))
      .find((thing) => thing.data['wrongChest'] === true)!;
    const hot = chest.contents().filter((one) => one.data['hotChest'] === chest.serial);
    assert.ok(hot.length >= 1);
    assert.ok(hot.every((one) => one.hue === 1258));
  });

  test("the maze's walls are unseen until someone stands beside one", async () => {
    const w = await world();
    w.service<Wrong>('wrong').place();
    const [, spots] = MAZE_WALLS[0]!;
    const [x, y] = spots[0]!;
    const wall = w.s.world.items
      .at(FEL, x, y)
      .map((item) => w.s.scripts.thing(item))
      .find((thing) => thing.data['wrongMaze'] === true)!;
    assert.ok(wall.hidden);
    const m = w.person(1, { map: FEL, x: x + 3, y });
    w.step(m, { map: FEL, x: x + 1, y });
    assert.ok(!wall.hidden);
    w.step(m, { map: FEL, x: x + 2, y });
    assert.ok(wall.hidden);
  });

  test('the jailor puts whoever he strikes back in the cell; dying in the prison is the cell, raised every other time; no harm in the cell', async () => {
    const w = await world();
    const wrong = w.service<Wrong>('wrong');
    const m = w.person(1, { map: FEL, x: 5710, y: 650 });
    wrong.capture(w.being(m));
    assert.deepEqual([m.x, m.y], [CELL.x, CELL.y]);
    assert.ok(w.s.clilocs(m).includes(1152076));
    assert.ok(w.s.events.some((e) => e.type === 'wrong.captured'));
    const other = w.person(2, { map: FEL, x: CELL.x + 1, y: CELL.y });
    assert.ok(w.engine.forbidden('harm', w.being(other), w.being(m)));
    // Slain in the prison: put back in the cell and raised.
    w.s.world.relocate(m, { map: FEL, x: 5712, y: 660, z: 0 });
    w.being(m).slay();
    w.s.clock.advance(1100);
    assert.deepEqual([m.x, m.y], [CELL.x, CELL.y]);
    assert.ok(!w.being(m).dead, 'raised');
    w.s.world.relocate(m, { map: FEL, x: 5712, y: 660, z: 0 });
    w.being(m).slay();
    w.s.clock.advance(1100);
    assert.deepEqual([m.x, m.y], [CELL.x, CELL.y]);
    assert.ok(w.being(m).dead, 'the second time, not');
  });

  test("the jailor's own ways: a spell on him leaves its caster walking; he terrifies who comes near", async () => {
    const w = await world();
    const m = w.person(1, { map: FEL, x: 5710, y: 650 });
    const jailor = w.make('demonicjailor', { map: FEL, x: 5711, y: 650 });
    w.engine.adjusted('spellDamage', w.being(m), jailor, 10);
    assert.ok(w.s.clilocs(m).includes(500111));
    assert.equal(w.being(m).speed, 'walk');
    w.service<Wrong>('wrong').jailorThinks(jailor);
    assert.ok(w.s.clilocs(m).includes(1080342));
    assert.ok(w.being(m).frozen);
    w.s.clock.advance(5100);
    assert.ok(!w.being(m).frozen);
    w.s.clock.advance(10_000);
    assert.equal(w.being(m).speed, 'normal');
  });

  test("the treasure room's things burn in Wrong, go back if put down, and are freed outside", async () => {
    const w = await world();
    const wrong = w.service<Wrong>('wrong');
    wrong.place();
    const [cx, cy] = HOT_CHESTS[0]!;
    const chest = w.s.world.items
      .at(FEL, cx, cy)
      .map((item) => w.s.scripts.thing(item))
      .find((thing) => thing.data['wrongChest'] === true)!;
    const hot = chest.contents().find((one) => one.data['hotChest'] === chest.serial)!;
    const ownHue = hot.data['hotHue'];
    const m = w.person(1, { map: FEL, x: cx + 1, y: cy });
    const me = w.being(m);
    hot.putIn(me.pack!);
    const before = m.hits;
    w.s.clock.advance(3100);
    assert.ok(m.hits < before, 'it burns');
    // Put down, it goes back.
    assert.ok(w.engine.forbidden('drop', me, hot));
    w.s.clock.advance(100);
    assert.ok(hot.isWithin(chest));
    assert.ok(w.s.clilocs(m).includes(1152083));
    // Carried out of Wrong, freed.
    hot.putIn(me.pack!);
    w.s.world.relocate(m, { map: FEL, x: 2000, y: 200, z: 0 });
    w.s.clock.advance(3100);
    assert.equal(hot.data['hotChest'], undefined);
    // Its own colour again: whatever it had before the curse (which may by chance be the curse's own).
    assert.equal(hot.hue, ownHue);
    assert.ok(w.s.clilocs(m).includes(1152085));
  });

  test("one of the treasure room's things burns worn or held as it does carried, and is freed outside", async () => {
    const w = await world();
    const wrong = w.service<Wrong>('wrong');
    wrong.place();
    const [cx, cy] = HOT_CHESTS[0]!;
    const chest = w.s.world.items
      .at(FEL, cx, cy)
      .map((item) => w.s.scripts.thing(item))
      .find((thing) => thing.data['wrongChest'] === true)!;
    const hot = chest.contents().find((one) => one.data['hotChest'] === chest.serial)!;
    const m = w.person(1, { map: FEL, x: cx + 1, y: cy });
    const me = w.being(m);
    // On a layer of its own, out of the pack.
    assert.ok(me.putOn(hot, 22));
    assert.ok(!hot.isWithin(me.pack!));
    const before = m.hits;
    w.s.clock.advance(3100);
    assert.ok(m.hits < before, 'it burns');
    w.s.world.relocate(m, { map: FEL, x: 2000, y: 200, z: 0 });
    w.s.clock.advance(3100);
    assert.equal(hot.data['hotChest'], undefined);
    assert.ok(w.s.clilocs(m).includes(1152085));
  });

  test('a bedroll searched: a trap, nothing, or a mysterious tunnel out', async () => {
    const w = await world();
    const wrong = w.service<Wrong>('wrong');
    wrong.place();
    const bedrolls = BEDROLLS.flatMap(([x, y]) =>
      w.s.world.items
        .at(FEL, x, y)
        .map((item) => w.s.scripts.thing(item))
        .filter((thing) => thing.kind?.startsWith('wrong bedroll') === true),
    );
    assert.equal(bedrolls.length, BEDROLLS.length);
    const plain = bedrolls.find((one) => one.data['to'] === undefined)!;
    const at = plain.spot!;
    const m = w.person(1, { map: FEL, x: at.x + 1, y: at.y, z: at.z });
    const before = m.hits;
    withLuck(0.2, () => wrong.useBedroll(plain, w.being(m)));
    assert.ok(m.hits < before, 'a trap');
    assert.ok(!plain.exists);
    const other = bedrolls.find((one) => one.data['to'] === undefined && one.exists)!;
    w.s.world.relocate(m, {
      map: FEL,
      x: other.spot!.x + 1,
      y: other.spot!.y,
      z: other.spot!.z ?? 0,
    });
    withLuck(0.9, () => wrong.useBedroll(other, w.being(m)));
    assert.ok(w.s.clilocs(m).includes(1152212));
    const way = bedrolls.find((one) => one.data['to'] !== undefined)!;
    const to = way.data['to'] as { x: number; y: number };
    const spot = way.spot!;
    w.s.world.relocate(m, { map: FEL, x: spot.x + 1, y: spot.y, z: spot.z ?? 0 });
    wrong.useBedroll(way, w.being(m));
    const tunnel = w.s.world.items
      .at(FEL, spot.x, spot.y)
      .map((item) => w.s.scripts.thing(item))
      .find((thing) => thing.kind === 'mysterious tunnel')!;
    assert.ok(tunnel);
    w.step(m, { map: FEL, x: spot.x, y: spot.y, z: spot.z });
    assert.deepEqual([m.x, m.y], [to.x, to.y]);
  });

  test('the stealables are stolen from 100 Stealing: a Blanket of Darkness, and a Torture Rack as its deed', async () => {
    const w = await world();
    w.service<Wrong>('wrong').place();
    const blanket = STEALABLES[0]!;
    const [bx, by] = blanket.at;
    const thing = w.s.world.items
      .at(FEL, bx, by)
      .map((item) => w.s.scripts.thing(item))
      .find((one) => one.kind === 'blanket of darkness')!;
    assert.ok(thing.fixed);
    const novice = w.person(1, { map: FEL, x: bx + 1, y: by }, { [skill('Stealing')]: 80 });
    const thievery = w.service<{ steal(by: Being): void }>('thievery');
    thievery.steal(w.being(novice));
    w.s.pick(novice, w.s.world.items.get(thing.serial)!);
    assert.ok(w.s.clilocs(novice).includes(1060025));
    const thief = w.person(2, { map: FEL, x: bx, y: by + 1 }, { [skill('Stealing')]: 120 });
    thievery.steal(w.being(thief));
    withLuck(0, () => w.s.pick(thief, w.s.world.items.get(thing.serial)!));
    assert.ok(thing.isWithin(w.being(thief).pack!));
    assert.ok(!thing.fixed);
    const rack = STEALABLES.find((one) => one.kind === 'torture rack south')!;
    const [rx, ry] = rack.at;
    const piece = w.s.world.items
      .at(FEL, rx, ry)
      .map((item) => w.s.scripts.thing(item))
      .find((one) => one.kind === 'torture rack')!;
    w.s.world.relocate(thief, { map: FEL, x: rx, y: ry + 1, z: 0 });
    thievery.steal(w.being(thief));
    withLuck(0, () => w.s.pick(thief, w.s.world.items.get(piece.serial)!));
    assert.ok(w.kindIn(thief, 'torture rack south deed'));
    assert.ok(!piece.exists);
  });

  test("Fezzik's stinking cauldron lets out gooey maggots, who slime the ground", async () => {
    const w = await world();
    const wrong = w.service<Wrong>('wrong');
    const m = w.person(1, { map: FEL, x: 5700, y: 600 });
    const fezzik = w.make('fezzik', { map: FEL, x: 5701, y: 600 });
    withLuck(0.1, () => wrong.fezzikHurt(fezzik));
    const cauldron = w.s.world.items
      .at(FEL, fezzik.x, fezzik.y)
      .find((item) => item.itemId === 0x142a);
    assert.ok(cauldron, 'a stinking cauldron');
    w.s.clock.advance(10_100);
    assert.ok(!w.s.world.items.get(cauldron.serial), 'gone');
    const maggots = w.engine.creatures().filter((one) => one.kind === 'gooeymaggots');
    assert.ok(maggots.length >= 1 && maggots.length <= 2);
    w.s.clock.advance(3 * 60_000 + 500);
    assert.ok(
      maggots.every((one) => one.gone),
      'gone after three minutes',
    );
    void m;
  });

  test("the prisoners' quest, and none may harm a prisoner until it is led", async () => {
    const w = await world();
    const quest = ML_QUESTS.get('we who are about to die');
    assert.ok(quest);
    assert.equal(quest.title, 1152096);
    assert.deepEqual(quest.objectives[0], {
      kind: 'escort',
      region: 'Wrong Entrance',
      compassion: 400,
    });
    assert.ok(ML_QUESTERS.get('wrong prisoner') ?? ML_QUESTERS.get('wrongprisoner'));
    const m = w.person(1, { map: FEL, x: 5800, y: 600 });
    const prisoner = w.make('wrongprisoner', { map: FEL, x: 5801, y: 600 });
    assert.ok(w.engine.forbidden('harm', w.being(m), prisoner));
    const entrance = w.person(3, { map: TRAM, x: 2040, y: 230 });
    assert.ok(w.being(entrance).in('Wrong Entrance'));
  });
});

// ---- Covetous and the Void Pool ------------------------------------------------------------------

describe('Covetous and the Void Pool (Publish 76)', () => {
  test("the waves' sizes and stages, and points that count each wave at its own stage", () => {
    assert.equal(waveSize(1), 8);
    assert.equal(waveSize(25), 15);
    assert.deepEqual([1, 2, 4, 5, 9, 10, 15].map(stageOf), [0, 1, 1, 1, 1, 2, 3]);
    // Ten waves helped with: 0 + 1 × 8 + 2 = 10 on Trammel, 20 on Felucca; the game's scripts would give 2 × 10.
    const stages = Array.from({ length: 10 }, (_, i) => stageOf(i + 1));
    assert.equal(battlePoints(stages, false), 10);
    assert.equal(battlePoints(stages, true), 20);
  });

  test('a battle begins fifteen minutes after the pool is placed, with someone there; its waves come for the pool', async () => {
    const w = await world();
    const pool = w.service<VoidPool>('void-pool');
    assert.ok(pool.place() > 0);
    const m = w.person(1, { map: TRAM, x: 5510, y: 2010 });
    w.s.clock.advance(15 * 60_000 + 1500);
    assert.ok(w.s.clilocs(m).includes(1152527));
    assert.ok(w.s.clilocs(m).includes(1152528));
    w.s.clock.advance(8000);
    const status = pool.status() as {
      facets: { map: number; ongoing: boolean; wave: number; out: number }[];
    };
    const tram = status.facets.find((one) => one.map === TRAM)!;
    assert.ok(tram.ongoing);
    assert.equal(tram.wave, 1);
    assert.equal(tram.out, waveSize(1));
    const fel = status.facets.find((one) => one.map === FEL)!;
    assert.ok(!fel.ongoing, 'nobody on Felucca');
    assert.ok(w.s.events.some((e) => e.type === 'void-pool.started'));
  });

  test("a wave's gates are never saved, and close of themselves; the best wave board shows the record battle", async () => {
    const w = await world();
    const pool = w.service<VoidPool & { showBestWave(by: Being): void }>('void-pool');
    pool.place();
    const m = w.person(1, { map: FEL, x: 5510, y: 2010 });
    pool.staff('start', { map: FEL });
    const gates = (): { transient?: boolean }[] =>
      [...w.s.world.items.all()].filter(
        (item) =>
          item.itemId === 0x0f6c &&
          item.place.kind === 'world' &&
          item.place.map === FEL &&
          Math.abs(item.place.x - 5530) < 70 &&
          Math.abs(item.place.y - 2010) < 20,
      );
    assert.equal(gates().length, 2, 'two gates as a wave begins');
    assert.ok(
      gates().every((gate) => gate.transient === true),
      'a restart leaves none open',
    );
    w.s.clock.advance(8000);
    assert.equal(gates().length, 0, 'closed once the wave has come through');
    // A record kept, and the board read from within three tiles.
    w.s.world.setScriptData('void-pool', `stats:${FEL}`, {
      bestSingle: {},
      overall: {},
      top: [],
      bestWave: { waves: 14, total: 9100, date: '2026-03-02', score: { [m.serial]: 9100 } },
    });
    const board = w.being(m).drop('void pool best wave board', 1);
    assert.ok(board);
    assert.equal(board.fixed, true);
    const windows = m.gumps.size;
    w.s.scripts.use(m, w.s.world.items.get(board.serial)!);
    assert.equal(m.gumps.size, windows + 1, 'its window is shown');
    const far = w.person(2, { map: FEL, x: 5530, y: 2010 });
    w.s.scripts.use(far, w.s.world.items.get(board.serial)!);
    assert.equal(far.gumps.size, 0, 'not from afar');
  });

  test('kills score, cleared waves add their bonus, and a lost battle gives each wave its own stage in points', async () => {
    const w = await world();
    const pool = w.service<VoidPool>('void-pool');
    pool.place();
    const m = w.person(1, { map: FEL, x: 5510, y: 2010 });
    assert.equal(pool.staff('start', { map: FEL }), 'Began 1 battle.');
    const killAll = (): void => {
      for (const one of w.engine
        .creatures()
        .filter((c) => c.data['voidSpawn'] === true && !c.dead)) {
        one.damage(1, w.being(m));
        one.slay(w.being(m));
      }
    };
    // The first wave (stage 0), and ten seconds after it the second (stage 1).
    w.s.clock.advance(7000);
    killAll();
    w.s.clock.advance(4000);
    w.s.clock.advance(7000);
    killAll();
    const status = pool.status() as {
      facets: { map: number; wave: number; score: { serial: number; score: number }[] }[];
    };
    const fel = status.facets.find((one) => one.map === FEL)!;
    assert.equal(fel.wave, 2);
    // The second wave's clearing bonus: 125 for its stage.
    assert.ok(fel.score.find((one) => one.serial === m.serial)!.score >= 125);
    const before = pool.points(w.being(m));
    pool.staff('end', { map: FEL });
    const earned = pool.points(w.being(m)) - before;
    // Felucca doubles: wave one's stage 0 and wave two's 1, twice: 2 (the game's scripts would count both at stage 1: 4).
    assert.equal(earned, 2);
    assert.ok(w.s.clilocs(m).includes(1152649));
    assert.ok(w.s.clilocs(m).includes(1152650));
    assert.ok(w.s.events.some((e) => e.type === 'void-pool.lost'));
  });

  test("creatures of a wave killed in one blow each score for their killer: the blow that kills is the killer's", async () => {
    const w = await world();
    const pool = w.service<VoidPool>('void-pool');
    pool.place();
    const m = w.person(1, { map: FEL, x: 5510, y: 2010 });
    assert.equal(pool.staff('start', { map: FEL }), 'Began 1 battle.');
    const killAll = (): void => {
      const wave = w.engine.creatures().filter((c) => c.data['voidSpawn'] === true && !c.dead);
      assert.ok(wave.length > 0);
      for (const one of wave) one.damage(one.hits + 1000, w.being(m));
      assert.ok(
        wave.every((one) => one.dead),
        'each killed by its one blow',
      );
    };
    // The first wave (stage 0), and the second (stage 1): clearing it is worth 125 to who killed in it.
    w.s.clock.advance(7000);
    killAll();
    w.s.clock.advance(11000);
    killAll();
    const status = pool.status() as {
      facets: { map: number; score: { serial: number; score: number }[] }[];
    };
    const score = status.facets.find((one) => one.map === FEL)!.score;
    assert.ok(
      (score.find((one) => one.serial === m.serial)?.score ?? 0) >= 125,
      JSON.stringify(score),
    );
  });
  test("after a restart the third level keeps its creatures, not filled again, and a battle's are gone", async () => {
    const w = await world();
    const pool = w.service<VoidPool>('void-pool');
    pool.place();
    w.s.clock.advance(11_000);
    const third = (engine: typeof w.engine) =>
      engine.creatures().filter((one) => typeof one.data['level3Area'] === 'string' && !one.dead);
    const before = third(w.engine)
      .map((one) => one.serial)
      .sort();
    assert.ok(before.length > 0, 'the third level filled');
    w.person(1, { map: FEL, x: 5510, y: 2010 });
    pool.staff('start', { map: FEL });
    w.s.clock.advance(8000);
    const wave = w.engine.creatures().filter((one) => one.data['voidSpawn'] === true);
    assert.ok(wave.length > 0, 'a wave out');
    assert.ok(
      wave.every((one) => one.passing),
      'not saved',
    );

    const again = w.s.restart();
    await again.scripts.load(null);
    again.clock.advance(21_000);
    const engine = again.scripts.engine;
    assert.deepEqual(
      third(engine)
        .map((one) => one.serial)
        .sort(),
      before,
      'the same creatures, none more',
    );
    for (const one of third(engine))
      if (one.data['covetousResists'] !== undefined)
        assert.ok(one.resistMod('covetous level'), 'grown resistances laid on again');
    assert.equal(
      engine.creatures().filter((one) => one.data['voidSpawn'] === true).length,
      0,
      "none of the battle's",
    );
  });

  test('a wave is cleared once all of it have come through the gates and fallen, and its bonus is given once', async () => {
    const w = await world();
    const pool = w.service<VoidPool>('void-pool');
    pool.place();
    const m = w.person(1, { map: FEL, x: 5510, y: 2010 });
    pool.staff('start', { map: FEL });
    const killAll = (): void => {
      for (const one of w.engine
        .creatures()
        .filter((c) => c.data['voidSpawn'] === true && !c.dead)) {
        one.damage(1, w.being(m));
        one.slay(w.being(m));
      }
    };
    const score = (): number =>
      (
        pool.status() as {
          facets: { map: number; score: { serial: number; score: number }[] }[];
        }
      ).facets
        .find((one) => one.map === FEL)!
        .score.find((one) => one.serial === m.serial)?.score ?? 0;
    w.s.clock.advance(7000);
    killAll();
    // The second wave's first few through the gates, slain while the rest are yet to come: no bonus yet.
    w.s.clock.advance(4500);
    killAll();
    assert.ok(score() < 125, 'the wave is not cleared while more are to come');
    w.s.clock.advance(1600);
    killAll();
    assert.ok(score() < 125);
    w.s.clock.advance(6000);
    killAll();
    assert.ok(score() >= 125 && score() < 250, 'cleared once');
  });

  test("the pool's walls give way to fifteen telling blows", async () => {
    const w = await world();
    const pool = w.service<VoidPool>('void-pool');
    pool.place();
    w.person(1, { map: TRAM, x: 5510, y: 2010 });
    pool.staff('start', { map: TRAM });
    w.s.clock.advance(7000);
    const raider = w.engine.creatures().find((c) => c.data['voidSpawn'] === true)!;
    assert.ok(raider);
    raider.data['cantWalk'] = true;
    w.engine.teleport(raider, { map: TRAM, x: 5500, y: 1998, z: 0 });
    withLuck(0.4, () => w.s.clock.advance(20_000));
    const status = pool.status() as { facets: { map: number; ongoing: boolean }[] };
    assert.ok(!status.facets.find((one) => one.map === TRAM)!.ongoing, 'lost');
  });

  test('a creature of Covetous grows with its level', async () => {
    const w = await world();
    const pool = w.service<VoidPool>('void-pool');
    const low = w.make('vilecadaver', { map: FEL, x: 5550, y: 1850 });
    low.data['covetousLevel'] = 1;
    pool.grow(low);
    const high = w.make('vilecadaver', { map: FEL, x: 5551, y: 1850 });
    high.data['covetousLevel'] = 45;
    withLuck(0.5, () => pool.grow(high));
    assert.ok(high.hitsMax > low.hitsMax);
    assert.ok(high.baseSkill('Tactics') > low.baseSkill('Tactics'));
    assert.ok(high.resists.physical > low.resists.physical);
  });

  test("Vela gives the pool's rewards for points", async () => {
    const w = await world();
    const pool = w.service<VoidPool>('void-pool');
    const m = w.person(1, { map: TRAM, x: 2254, y: 1208 });
    const finder = REWARDS.findIndex((one) => one.kind === 'magical fish finder');
    assert.ok(typeof pool.buy(w.being(m), finder) !== 'string');
    assert.ok(w.s.clilocs(m).includes(1073122));
    pool.addPoints(w.being(m), 300);
    assert.equal(typeof pool.buy(w.being(m), finder), 'string');
    assert.equal(pool.points(w.being(m)), 50);
    assert.ok(w.kindIn(m, 'magical fish finder'));
    assert.ok(w.s.clilocs(m).includes(1073621));
    const heph = REWARDS.findIndex((one) => one.kind === 'hephaestus');
    pool.addPoints(w.being(m), 2000);
    pool.buy(w.being(m), heph);
    const shield = w.kindIn(m, 'hephaestus')!;
    assert.equal((shield.data['properties'] as Record<string, number>)['antique'], 1);
    assert.equal(shield.data['maxHits'], 250);
    assert.ok(w.s.events.some((e) => e.type === 'void-pool.reward'));
  });

  test("the rewards at work: a harvest map, a smelter's talisman, a cauldron of transmutation", async () => {
    const w = await world();
    const pool = w.service<VoidPool>('void-pool');
    const m = w.person(1, { map: FEL, x: 1000, y: 1000 });
    const me = w.being(m);
    const index = REWARDS.findIndex(
      (one) => one.kind === 'harvest map' && one.material === 'valorite',
    );
    const map = pool.makeReward(me.pack!, index)!;
    map.set('target', { map: FEL, x: 1003, y: 1004 });
    const uses = Number(map.data['uses']);
    assert.equal(
      pool.harvestMapFor(me, 'ore', { map: FEL, x: 1001, y: 1001 }, 8, false),
      'valorite',
    );
    assert.equal(pool.harvestMapFor(me, 'wood', { map: FEL, x: 1001, y: 1001 }, 8), undefined);
    assert.equal(pool.harvestMapFor(me, 'ore', { map: FEL, x: 1020, y: 1001 }, 8), undefined);
    assert.equal(pool.harvestMapFor(me, 'ore', { map: FEL, x: 1001, y: 1001 }, 8), 'valorite');
    assert.equal(Number(map.data['uses']), uses - 1);
    const talisman = pool.makeReward(
      me.pack!,
      REWARDS.findIndex((one) => one.kind === 'smelters talisman' && one.material === 'agapite'),
    )!;
    assert.ok(!pool.smelterAssists(me, 'agapite'), 'not worn');
    me.putOn(talisman, 9);
    assert.ok(pool.smelterAssists(me, 'agapite'));
    assert.ok(!pool.smelterAssists(me, 'verite'));
    // A cauldron of golden: three ingots make one of agapite.
    const cauldron = me.drop('cauldron of transmutation', 1)!;
    cauldron.set('material', 'golden');
    cauldron.set('owner', me.serial);
    cauldron.set('charges', 5000);
    const ingots = me.pack!.add('golden ingots', 10)!;
    pool.useCauldron(cauldron, me);
    w.s.pick(m, w.s.world.items.get(ingots.serial)!);
    assert.ok(w.s.clilocs(m).includes(1152636));
    assert.equal(w.kindIn(m, 'agapite ingots')?.amount, 3);
    assert.equal(ingots.amount, 1);
    assert.equal(cauldron.data['charges'], 4997);
  });

  test('the revamp ends the old points of the pool and the third level, and gives the first level its own creatures', async () => {
    const w = await world();
    const pool = w.service<VoidPool>('void-pool');
    const base = { name: 'p', z: 0, range: 5, max: 2, minDelay: 60, maxDelay: 120 };
    const old = {
      ...base,
      id: 'a',
      map: FEL,
      x: 5417,
      y: 1877,
      entries: [{ kind: 'gazer', max: 2 }],
    };
    const revised = pool.revise(old)!;
    assert.equal(revised.length, 2);
    assert.equal(revised[0]!.until, 'hs');
    assert.equal(revised[1]!.since, 'hs');
    assert.equal(revised[1]!.entries[0]!.kind, 'strangegazer');
    const inPool = {
      ...base,
      id: 'b',
      map: TRAM,
      x: 5417,
      y: 1975,
      entries: [{ kind: 'corpser', max: 3 }],
    };
    assert.deepEqual(
      pool.revise(inPool)!.map((one) => one.until),
      ['hs'],
    );
    const hsLevel3 = {
      ...base,
      id: 'c',
      map: TRAM,
      x: 5579,
      y: 1859,
      since: 'hs',
      entries: [{ kind: 'lich', max: 3 }],
    };
    assert.deepEqual(pool.revise(hsLevel3), []);
    assert.equal(pool.revise({ ...old, x: 100, y: 100 }), undefined);
  });

  test('no magic to the Void Pool, its menu on oneself, and no loot on a void creature', async () => {
    const w = await world();
    const pool = w.service<VoidPool>('void-pool');
    pool.place();
    assert.ok(pool.travelForbidden('recallTo', { map: FEL, x: 5500, y: 2000 }));
    assert.equal(pool.travelForbidden('recallFrom', { map: FEL, x: 5500, y: 2000 }), undefined);
    assert.equal(pool.travelForbidden('recallTo', { map: FEL, x: 1000, y: 1000 }), undefined);
    const m = w.person(1, { map: FEL, x: 5510, y: 2010 });
    assert.equal(pool.menu(w.being(m), w.being(m))[0]?.cliloc, 1152531);
    pool.staff('start', { map: FEL });
    w.s.clock.advance(7000);
    const raider = w.engine.creatures().find((c) => c.data['voidSpawn'] === true)!;
    const corpse = w.being(m).drop(0x0e75, 1)!;
    corpse.add(0x0eed, 50);
    pool.died(raider, corpse);
    assert.equal(corpse.contents().length, 0);
    assert.ok(w.engine.forbidden('use', w.being(m), corpse));
  });

  test("Cora's aura drains the mana of those about her; slain, she may give an artifact, a gargoyle its gargish form", async () => {
    const w = await world();
    const pool = w.service<VoidPool>('void-pool');
    const m = w.person(1, { map: FEL, x: 5457, y: 1809 });
    const cora = w.make('corathesorceress', { map: FEL, x: 5457, y: 1808 });
    m.mana = 100;
    withLuck(0.5, () => pool.coraThinks(cora));
    assert.ok(m.mana < 100);
    assert.ok(w.s.clilocs(m).includes(1153114));
    cora.damage(5, w.being(m));
    const corpse = w.being(m).drop(0x0e75, 1)!;
    withLuck(0.1, () => pool.died(cora, corpse));
    assert.ok(w.s.clilocs(m).includes(1062317));
    assert.ok(w.s.events.some((e) => e.type === 'void-pool.artifact'));
  });

  test('the magical fish finder shows the schools, and within twenty tiles of one the rare fish bite ten times as often', async () => {
    const s = scene();
    s.world.tileData = testTerrain().data;
    // A sea of the test's own: water everywhere but a strip of grass at the west edge.
    const blocks = SIZE >> 3;
    const land = Buffer.alloc(blocks * blocks * 196);
    for (let x = 0; x < SIZE; x++)
      for (let y = 0; y < SIZE; y++) {
        const cell = ((x >> 3) * blocks + (y >> 3)) * 196 + 4 + ((y & 7) * 8 + (x & 7)) * 3;
        land.writeUInt16LE(x <= 6 ? GRASS : WATER, cell);
        land.writeInt8(x <= 6 ? 0 : -5, cell + 2);
      }
    const index = Buffer.alloc(blocks * blocks * 12);
    for (let block = 0; block < blocks * blocks; block++) index.writeInt32LE(-1, block * 12);
    s.world.map(0).tiles = new TileMatrix(SIZE, land, index, Buffer.alloc(0));
    s.world.setEra('hs', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const pool = s.world.services.get('void-pool') as unknown as VoidPool;
    const fishing = s.world.services.get('fishing') as unknown as {
      rareFor(
        fisher: { fishing: number; map: number; x: number; y: number },
        how: { school?: boolean },
      ): string | undefined;
    };
    const m = s.person(1, 'Fisher', 40, 32, { [skill('Fishing')]: 120 });
    const me = s.scripts.being(m);
    assert.ok(!pool.schoolFor(me), 'no finder');
    pool.makeReward(
      me.pack!,
      REWARDS.findIndex((one) => one.kind === 'magical fish finder'),
    );
    const finder = me.pack!.contents().find((one) => one.kind === 'magical fish finder')!;
    // Every school where the dice put it: the middle of the sea.
    withLuck(0.5, () => pool.useFishFinder(finder, me));
    assert.ok(s.clilocs(m).includes(1152647), 'right here');
    assert.ok(pool.schoolFor(me));
    const deep = { fishing: 120, map: 0, x: 32, y: 32 };
    const plain = withLuck(0.05, () => fishing.rareFor(deep, {}));
    const schooled = withLuck(0.05, () => fishing.rareFor(deep, { school: true }));
    assert.notEqual(plain, schooled);
    assert.equal(schooled, 'great barracuda');
  });

  test("a smelter's talisman worn makes its ore's smelting sure, whatever the skill", async () => {
    const w = await world();
    const pool = w.service<VoidPool>('void-pool');
    const gathering = w.service<{ smelt(by: Being, ore: Thing): void }>('gathering');
    const m = w.person(1, { map: FEL, x: 1000, y: 1000 }, { [skill('Mining')]: 10 });
    const me = w.being(m);
    w.s.world.items.create(0x0fb1, { kind: 'world', map: FEL, x: 1001, y: 1000, z: 0 });
    const ore = me.pack!.add('valorite ore', 3)!;
    gathering.smelt(me, ore);
    assert.ok(ore.exists, 'not without the skill');
    const talisman = pool.makeReward(
      me.pack!,
      REWARDS.findIndex((one) => one.kind === 'smelters talisman' && one.material === 'valorite'),
    )!;
    me.putOn(talisman, 9);
    withLuck(0.99, () => gathering.smelt(me, ore));
    assert.equal(w.kindIn(m, 'valorite ingots')?.amount, 6);
    assert.ok(w.s.clilocs(m).includes(1152620));
    assert.equal(talisman.data['uses'], 5999);
  });

  test("the world's spawns take the revamp's Covetous: the first level's own creatures, nothing of old in the Void Pool", async () => {
    const s = scene();
    for (const kind of BESTIARY) if (CREATURES.has(kind.key)) s.scripts.builtin(kind);
    for (const kind of BESTIARY)
      if (['strangegazer', 'gazer', 'corpser'].includes(kind.key)) s.scripts.builtin(kind);
    s.world.maps.set(FEL, {
      id: FEL,
      name: 'Felucca',
      width: 7168,
      height: 4096,
      fileIndex: 0,
      tiles: undefined,
    });
    const point = (id: string, x: number, y: number, kind: string) => ({
      id,
      name: id,
      map: FEL,
      x,
      y,
      z: 0,
      range: 5,
      max: 1,
      minDelay: 60,
      maxDelay: 60,
      entries: [{ kind, max: 1 }],
    });
    s.world.content = {
      ...s.world.content,
      regions: REGIONS,
      spawns: [point('level one', 5417, 1877, 'gazer'), point('pool', 5417, 1975, 'corpser')],
    };
    s.world.setEra('hs', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const spawns = s.world.services.get('world-spawns') as unknown as {
      generate(): { points: number; spawners: number };
    };
    spawns.generate();
    const kinds = s.scripts.engine.spawners(FEL).map((one) => one.kind);
    assert.ok(kinds.includes('strangegazer'));
    assert.ok(!kinds.includes('gazer'));
    assert.ok(!kinds.includes('corpser'));
  });

  test('a gargoyle given an artifact of Covetous is given its gargish form', async () => {
    const w = await world();
    const pool = w.service<VoidPool>('void-pool');
    const m = w.person(1, { map: FEL, x: 5457, y: 1809 });
    w.being(m).setRace('gargoyle');
    const cora = w.make('corathesorceress', { map: FEL, x: 5457, y: 1808 });
    cora.damage(5, w.being(m));
    // The dice: three in ten, the one who fought her, and the fifth artifact, Hephaestus.
    const rolls = [0.1, 0.5, 0.9];
    const real = Math.random;
    Math.random = () => rolls.shift() ?? 0.5;
    try {
      pool.died(cora, undefined);
    } finally {
      Math.random = real;
    }
    const all = w.pack(m).map((one) => one.kind);
    assert.ok(all.includes('gargish hephaestus'));
    assert.ok(!all.includes('hephaestus'));
  });

  test('a harvest map in the pack gives its metal where it leads, whatever the skill, and the place is never worked out', async () => {
    const s = scene();
    s.world.setEra('hs', { by: 'a test', backup: null });
    await s.scripts.load(null);
    // Mountainside to the east of x 40.
    s.world.map(0).tiles = {
      contains: () => true,
      landId: (x: number) => (x >= 40 ? 220 : 3),
      landZ: () => 0,
      staticsAt: () => [],
    } as never;
    const pool = s.world.services.get('void-pool') as unknown as VoidPool;
    const miner = s.person(1, 'Dig', 39, 30, { [skill('Mining')]: 30 });
    const me = s.scripts.being(miner);
    const pick = s.give(miner, 0x0e86);
    const map = pool.makeReward(
      me.pack!,
      REWARDS.findIndex((one) => one.kind === 'harvest map' && one.material === 'valorite'),
    )!;
    map.set('target', { map: 0, x: 41, y: 31 });
    const uses = Number(map.data['uses']);
    for (let dig = 0; dig < 40; dig++) {
      s.scripts.use(miner, pick);
      s.pick(miner, { x: 40, y: 30 });
      withLuck(0.01, () => s.clock.advance(3300));
    }
    const ore = me.pack!.contents().find((one) => one.kind === 'valorite ore');
    assert.ok(ore, 'valorite ore, for a miner of 30');
    // Every dig (two, and a human's tenth more by the dice), the place never worked out.
    assert.equal(ore.amount, 120);
    assert.equal(Number(map.data['uses']), uses - 40);
  });

  test("a temporary forge is its owner's to destroy with an axe, and nobody else's", async () => {
    const w = await world();
    const pool = w.service<VoidPool>('void-pool');
    const m = w.person(1, { map: FEL, x: 1000, y: 1000 });
    const n = w.person(2, { map: FEL, x: 1000, y: 1002 });
    const forge = w.being(m).drop('temporary forge', 1)!;
    forge.set('owner', m.serial);
    assert.equal(pool.chop(w.being(n), forge), false);
    assert.ok(forge.exists);
    assert.equal(pool.chop(w.being(m), forge), true);
    assert.ok(!forge.exists);
    assert.ok(w.s.clilocs(m).includes(500461));
  });
});
