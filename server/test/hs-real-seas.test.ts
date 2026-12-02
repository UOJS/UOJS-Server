import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { Being, Thing } from '../src/scripting/index.ts';
import { createLogger } from '../src/log.ts';
import { loadContent } from '../src/world/content.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump } from '../src/world/interaction.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { loadClientData } from '../src/world/map-loader.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { World } from '../src/world/world.ts';
import { ZONES, type Zone } from '../scripts/game/features/npc-ships/_data.ts';
import { ISLAND, WARP_STRETCHES } from '../scripts/game/creatures/sea-bosses.ts';
import {
  BOAT_TYPES,
  WATER_LAND,
  inWaters,
  isWaterStatic,
  multiOf,
  type BoatType,
} from '../scripts/game/world/_ships.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * High Seas on the real maps: Felucca, Trammel and Tokuno read from the
 * client's own files, where the pirates and merchants sail, players' galleons
 * are put out, turned and steered by their courses, the deep sea is fished
 * and its creatures come up, and the sea bosses and the Sea Market are.
 *
 * The client folder is the one the AOS shard is set to read (its
 * config.json's uoDataDir), or the one UOJS_CLIENT_DIR names; where there is
 * none, these are skipped.
 */

function clientFolder(): string | undefined {
  const named = process.env['UOJS_CLIENT_DIR'];
  if (named) return existsSync(named) ? named : undefined;
  try {
    const config = JSON.parse(
      readFileSync(new URL('../shards/aos/config.json', import.meta.url), 'utf8'),
    ) as { uoDataDir?: unknown };
    const dir = typeof config.uoDataDir === 'string' ? config.uoDataDir : undefined;
    return dir && existsSync(dir) ? dir : undefined;
  } catch {
    return undefined;
  }
}
const CLIENT = clientFolder();
const skip = CLIENT ? false : 'no client folder to read the real maps from';

/** Runs with dice of a seed of its own: the same rolls each time, but not all one. */
function withSeed<T>(seed: number, run: () => T): T {
  const real = Math.random;
  let state = seed >>> 0 || 1;
  Math.random = () => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 0x1_0000_0000;
  };
  try {
    return run();
  } finally {
    Math.random = real;
  }
}

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const typeOf = (deed: string): BoatType => BOAT_TYPES.find((type) => type.deed === deed)!;
const ORC = typeOf('orc ship deed');
const GARGOYLE = typeOf('gargoyle ship deed');
const TOKUNO = typeOf('tokuno ship deed');
/** The galleons a stretch of sea's ships may be. */
const galleonsOf = (zone: Zone): BoatType[] =>
  zone.sort === 'pirate' ? [ORC] : [GARGOYLE, TOKUNO];

/** Open water a ship may be over, as the boats reckon it: the sea's ground, nothing else there, within the waters. */
function openWater(world: World, map: number, x: number, y: number): boolean {
  const tiles = world.map(map).tiles;
  if (!tiles || !inWaters(map, x, y)) return false;
  const fixtures = tiles.staticsAt(x, y).map((fixed) => fixed.id);
  return (
    (WATER_LAND.has(tiles.landId(x, y)) || fixtures.some(isWaterStatic)) &&
    fixtures.every(isWaterStatic)
  );
}
/** The tiles of a galleon's deck facing a way, from its middle. */
function deckOf(world: World, type: BoatType, facing: number): [number, number][] {
  const multi = world.multis?.get(multiOf(type, facing));
  assert.ok(multi, `the ${type.name}'s multi ${multiOf(type, facing)}`);
  return [...multi.at.keys()].map((key) => key.split(',').map(Number) as [number, number]);
}
const fitsAt = (
  world: World,
  type: BoatType,
  map: number,
  x: number,
  y: number,
  facing: number,
): boolean =>
  deckOf(world, type, facing).every(([dx, dy]) => openWater(world, map, x + dx, y + dy));
const roomToTurn = (world: World, type: BoatType, map: number, x: number, y: number): boolean =>
  [0, 1, 2, 3].every((facing) => fitsAt(world, type, map, x, y, facing));

const OFFSETS = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
] as const;
/**
 * A galleon sailing from a point to another as a plotted course is sailed:
 * each step the way to it among the eight, coming about first where it lies
 * abeam or astern. Where it arrives and how it faces, or where it would run
 * aground.
 */
function sailLeg(
  world: World,
  type: BoatType,
  map: number,
  from: readonly [number, number],
  facing: number,
  to: readonly [number, number],
): { at: [number, number]; facing: number } | { aground: string } {
  let [x, y] = from;
  for (let steps = 0; steps < 20_000; steps++) {
    const [dx, dy] = [to[0] - x, to[1] - y];
    if (dx === 0 && dy === 0) return { at: [x, y], facing };
    const [ax, ay] = [Math.abs(dx), Math.abs(dy)];
    const sx = ax * 2 < ay ? 0 : Math.sign(dx);
    const sy = ay * 2 < ax ? 0 : Math.sign(dy);
    const heading = OFFSETS.findIndex(([ox, oy]) => ox === sx && oy === sy);
    const relative = (heading - facing * 2 + 8) % 8;
    if (relative >= 2 && relative <= 6) {
      const turned = (facing + (relative <= 3 ? 1 : 3)) % 4;
      if (!fitsAt(world, type, map, x, y, turned))
        return { aground: `no room to come about at ${x}, ${y}` };
      facing = turned;
      continue;
    }
    const [ox, oy] = OFFSETS[heading]!;
    if (!fitsAt(world, type, map, x + ox, y + oy, facing))
      return { aground: `blocked at ${x}, ${y} heading ${heading}` };
    [x, y] = [x + ox, y + oy];
  }
  return { aground: 'never arrived' };
}

interface NpcApi {
  spawn(
    sort: 'pirate' | 'merchant',
    at: { map: number; x: number; y: number },
    zone?: string,
  ): number | undefined;
  describeShip(ship: number): Record<string, unknown> | undefined;
  status(): { ships: { serial: number; zone: string | null }[] };
}
interface BoatsApi {
  describe(ship: number): Record<string, unknown> | undefined;
  shipInfo(
    ship: number,
  ): { map: number; facing: number; x: number; y: number; type: BoatType } | undefined;
  isMoving(ship: number): boolean;
  sinkShip(ship: number): void;
  shipOf(who: Being): number | undefined;
  turnBy(ship: number, quarters: number): boolean;
  setCourse(ship: number, points: readonly (readonly [number, number])[]): void;
  followCourse(ship: number, slow?: boolean): void;
}

/** The sea's creatures, by their kinds. */
const SEA_KINDS = [
  'seaserpent',
  'deepseaserpent',
  'waterelemental',
  'kraken',
  'leviathan',
  'osiredon',
];

/** Felucca, Trammel and Tokuno from the client's own files, in High Seas, with every script. */
async function realSeas() {
  const s = scene(DEFAULT_MAPS.filter((map) => [0, 1, 4].includes(map.id)));
  loadClientData(s.world, CLIENT!, createLogger('silent'));
  // The game's own creatures where the content folder has been made, the sea's among them; the test's few otherwise, the sea's standing on a skeleton's numbers.
  const generated = fileURLToPath(new URL('../content/generated', import.meta.url));
  const made = existsSync(generated)
    ? loadContent(generated, createLogger('silent')).creatures
    : Object.fromEntries(SEA_KINDS.map((kind) => [kind, s.world.content.creatures['skeleton']!]));
  s.world.content = {
    ...s.world.content,
    creatures: { ...made, ...s.world.content.creatures },
  };
  s.world.setEra('hs', { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const npc = () => service<NpcApi>('npc-ships');
  const boats = () => service<BoatsApi>('boats');
  const press = (m: Mobile, button: number): void => {
    const open = [...m.gumps.entries()].at(-1);
    assert.ok(open, `${m.name} has no window open`);
    answerGump(m, open[0], open[1].typeId, { button, switches: [], text: new Map() });
  };
  /** Someone on a facet, at a spot. */
  const person = (serial: number, name: string, map: number, x: number, y: number, z = 0) => {
    const m = s.person(serial, name, x, y, { [skill('Fishing')]: 120 });
    s.world.relocate(m, { map, x, y, z });
    return m;
  };
  /** A player's galleon put out from its deed, facing as said (the window's buttons: 1 west, 2 north, 3 south, 4 east), and its owner put aboard. */
  const launch = (m: Mobile, deed: string, at: { x: number; y: number }, button = 2) => {
    const before = new Set(s.world.houses.keys());
    const made = being(m).give(deed, 1)!;
    s.scripts.use(m, s.world.items.get(made.serial)!);
    press(m, button);
    s.pick(m, at);
    const ship = [...s.world.houses.values()].find((house) => !before.has(house.serial));
    assert.ok(ship, `${m.name}'s ${deed} is put out at ${at.x}, ${at.y}`);
    s.world.relocate(m, { map: ship.map, x: ship.x, y: ship.y + 1, z: ship.z });
    assert.equal(boats().shipOf(being(m)), ship.serial, `${m.name} is aboard`);
    return ship.serial;
  };
  /** Where a ship is, and whether it is under way. */
  const where = (ship: number) => {
    const info = boats().shipInfo(ship)!;
    return { x: info.x, y: info.y, facing: info.facing, moving: boats().isMoving(ship) };
  };
  return { s, being, service, npc, boats, press, person, launch, where };
}
type Seas = Awaited<ReturnType<typeof realSeas>>;

/** Lets the game run, a little at a time, noting each ship's longest standstill and how far it went. */
function sail(h: Seas, ships: readonly number[], seconds: number, seed: number) {
  const record = new Map(
    ships.map((ship) => {
      const { x, y } = h.where(ship);
      return [ship, { x, y, still: 0, longestStill: 0, travelled: 0 }];
    }),
  );
  for (let t = 0; t < seconds; t += 5) {
    withSeed(seed + t, () => h.s.clock.advance(5_000));
    for (const [ship, one] of record) {
      const { x, y } = h.where(ship);
      const moved = Math.max(Math.abs(x - one.x), Math.abs(y - one.y));
      one.travelled += moved;
      one.still = moved === 0 ? one.still + 5 : 0;
      one.longestStill = Math.max(one.longestStill, one.still);
      [one.x, one.y] = [x, y];
    }
  }
  return record;
}

describe('High Seas on the real maps: the pirates’ and merchants’ seas', { skip }, () => {
  test('each stretch of sea is open water, and each point of its courses has room to come about', async () => {
    const { s } = await realSeas();
    for (const zone of ZONES) {
      const [x, y, w, h] = zone.rect;
      for (const type of galleonsOf(zone)) {
        let fit = 0;
        let tried = 0;
        for (let i = 0; i < w; i += 10)
          for (let j = 0; j < h; j += 10) {
            tried++;
            if (roomToTurn(s.world, type, zone.map, x + i, y + j)) fit++;
          }
        assert.ok(
          fit / tried >= 0.9,
          `${zone.key}: a ${type.name} has room to turn at ${fit} of ${tried} spots`,
        );
        for (const course of zone.courses)
          for (const [px, py] of course)
            assert.ok(
              roomToTurn(s.world, type, zone.map, px, py),
              `${zone.key}: a ${type.name} has room to come about at ${px}, ${py}`,
            );
      }
    }
  });

  test('each course sails round and round in open sea, whichever of its galleons sails it', async () => {
    const { s } = await realSeas();
    for (const zone of ZONES)
      for (const type of galleonsOf(zone))
        zone.courses.forEach((course, n) => {
          // Arrived at its first point (facing north, as it was put out), round to its first again: a course done is begun again.
          let at: readonly [number, number] = course[0]!;
          let facing = 0;
          for (let leg = 1; leg <= course.length; leg++) {
            const to = course[leg % course.length]!;
            const sailed = sailLeg(s.world, type, zone.map, at, facing, to);
            assert.ok(
              !('aground' in sailed),
              `${zone.key}, course ${n + 1}, a ${type.name} from ${at.join(', ')} to ${to.join(', ')}: ${'aground' in sailed ? sailed.aground : ''}`,
            );
            ({ at, facing } = sailed);
          }
        });
  });

  test('the spawner puts a ship out in each stretch with room to come about, and each sails its course for five minutes', async () => {
    const h = await realSeas();
    // Its first round is a quarter of an hour in.
    withSeed(11, () => h.s.clock.advance(15 * 60_000 + 1_000));
    const ships = h.npc().status().ships;
    assert.deepEqual(
      ships.map((one) => one.zone).sort(),
      ZONES.map((zone) => zone.key).sort(),
      'a ship in each stretch of sea',
    );
    for (const { serial, zone: key } of ships) {
      const zone = ZONES.find((one) => one.key === key)!;
      // Where it was put out (boats.placed): it has sailed its course since, and may be over the edge of its stretch by now.
      const placed = h.s.events.find((e) => e.type === 'boats.placed' && e.data['ship'] === serial);
      assert.ok(placed, `${key}: put out`);
      const [x, y] = [Number(placed.data['x']), Number(placed.data['y'])];
      const [rx, ry, rw, rh] = zone.rect;
      assert.ok(x >= rx && y >= ry && x < rx + rw && y < ry + rh, `${key}: put out in its stretch`);
      const type = h.boats().shipInfo(serial)!.type;
      assert.ok(roomToTurn(h.s.world, type, zone.map, x, y), `${key}: room to come about`);
      assert.ok(h.boats().describe(serial)!['course'], `${key}: on its course`);
    }
    const sailed = sail(
      h,
      ships.map((one) => one.serial),
      300,
      23,
    );
    for (const { serial, zone } of ships) {
      const one = sailed.get(serial)!;
      // Half speed is two tiles a second; coming about takes a while.
      assert.ok(one.travelled >= 400, `${zone}: sailed ${one.travelled} tiles in five minutes`);
      assert.ok(one.longestStill <= 10, `${zone}: stood still ${one.longestStill} seconds`);
    }
  });

  test("put out up against a coast or an islet, a ship steers round it to its course's first point", async () => {
    const h = await realSeas();
    // Off Jhelom's eastern shore, its course's first point beyond the headland to the south; and off Tokuno's islet north of its western point.
    for (const [map, x, y, key, n] of [
      [0, 1500, 3600, 'felucca jhelom pirates', 0],
      [1, 1500, 3660, 'trammel jhelom pirates', 0],
      [4, 1022, 1182, 'tokuno pirates', 2],
    ] as const) {
      const zone = ZONES.find((one) => one.key === key)!;
      const course = zone.courses[n]!;
      const ship = withSeed(3, () => h.npc().spawn('pirate', { map, x, y }));
      assert.ok(ship !== undefined, `put out at ${x}, ${y}`);
      assert.ok(
        'aground' in sailLeg(h.s.world, ORC, map, [x, y], 0, course[0]!),
        'straight there it would run aground',
      );
      h.boats().setCourse(ship, course);
      h.boats().followCourse(ship, true);
      const sailed = sail(h, [ship], 180, 5).get(ship)!;
      const nav = (h.boats().describe(ship)!['course'] as { nav: number }).nav;
      assert.ok(nav >= 1, `${key}: past its first point (bound for ${nav + 1})`);
      assert.ok(sailed.longestStill <= 10, `${key}: stood still ${sailed.longestStill} seconds`);
      h.boats().sinkShip(ship);
    }
  });

  test("a pirate makes for a player's galleon off Moonglow and fires on it", async () => {
    const h = await realSeas();
    const { npc, boats } = h;
    const hunted = h.person(1, 'Hunted', 0, 4500, 720);
    const ours = h.launch(hunted, 'tokuno ship deed', { x: 4500, y: 680 });
    const pirate = withSeed(5, () => npc().spawn('pirate', { map: 0, x: 4524, y: 680 }));
    assert.ok(pirate !== undefined);
    const before = boats().describe(ours)!['hits'] as number;
    const start = h.where(pirate);
    // Unprovoked, the weakest player its captain sees within twenty-five tiles: half a minute, before its shot and its crew's arrows have killed him.
    sail(h, [pirate], 30, 9);
    const end = h.where(pirate);
    const gap = (at: { x: number; y: number }) =>
      Math.max(Math.abs(at.x - 4500), Math.abs(at.y - 680));
    // Its foe is Hunted, unless its shot and arrows have already killed him, which ends the fight.
    if (!hunted.dead) assert.equal(npc().describeShip(pirate)!['fighting'], 'Hunted');
    assert.ok(gap(end) < gap(start), `it closed from ${gap(start)} tiles to ${gap(end)}`);
    assert.ok((boats().describe(ours)!['hits'] as number) < before, 'its shot strikes our hull');
  });
});

describe('High Seas on the real maps: players’ galleons', { skip }, () => {
  /** A sea chart of a stretch of a facet, a pixel a tile, pinned at some points. */
  const chart = (
    h: Seas,
    m: Mobile,
    facet: number,
    bounds: [number, number, number, number],
    pins: [number, number][],
  ) => {
    const map = h.being(m).give('sea chart', 1)!;
    const maps = h.service<{
      show(
        map: Thing,
        facet: number,
        bounds: [number, number, number, number],
        w: number,
        h: number,
      ): void;
      pinWorld(map: Thing, x: number, y: number): void;
    }>('maps');
    maps.show(map, facet, bounds, bounds[2] - bounds[0], bounds[3] - bounds[1]);
    for (const [x, y] of pins) maps.pinWorld(map, x, y);
    return h.s.world.items.get(map.serial)!;
  };

  for (const [facet, where, at, points] of [
    [
      0,
      'in the Britain bay',
      { x: 1560, y: 1826 },
      [
        [1600, 1826],
        [1650, 1840],
        [1660, 1890],
      ],
    ],
    [
      1,
      'off the Sea Market',
      { x: 4610, y: 2340 },
      [
        [4610, 2300],
        [4660, 2260],
        [4700, 2340],
      ],
    ],
  ] as const)
    test(`a galleon ${where} is put out, sails, comes about and follows a plotted course`, async () => {
      const h = await realSeas();
      const { s, boats } = h;
      const captain = h.person(1, 'Captain', facet, at.x, at.y + 30);
      const ship = h.launch(captain, 'tokuno ship deed', at);
      assert.equal(h.where(ship).facing, 0, 'facing north');
      s.say(captain, 'forward');
      s.clock.advance(2_100);
      s.say(captain, 'stop');
      assert.ok(h.where(ship).y < at.y - 4, `it sailed north (${h.where(ship).y})`);
      for (const [words, facing] of [
        ['turn right', 1],
        ['come about', 3],
        ['turn left', 2],
        ['turn left', 1],
      ] as const) {
        s.say(captain, words);
        s.clock.advance(3_000);
        assert.equal(h.where(ship).facing, facing, `"${words}"`);
      }
      // A course of three points, given to the pilot on a chart.
      const pilot = s.world
        .mobilesInRange(facet, h.where(ship).x, h.where(ship).y, 12)
        .find((m) => m.npc && boats().shipOf(s.scripts.being(m)) === ship)!;
      assert.ok(pilot, 'the pilot');
      const map = chart(
        h,
        captain,
        facet,
        [at.x - 200, at.y - 200, at.x + 200, at.y + 200],
        points.map(([x, y]) => [x, y]),
      );
      lift(s.world, captain, map.serial, map.amount);
      drop(s.world, captain, captain.holding?.item.serial ?? 0, 0, 0, 0, pilot.serial);
      assert.ok(s.clilocs(captain).includes(502577), 'A map!');
      assert.deepEqual(
        (boats().describe(ship)!['course'] as { points: number[][] }).points,
        points.map(([x, y]) => [x, y]),
      );
      s.say(captain, 'start');
      for (let i = 0; i < 120 && s.clilocs(captain).at(-1) !== 502515; i++) s.clock.advance(1_000);
      assert.equal(s.clilocs(captain).at(-1), 502515, 'The course is completed, sir.');
      const end = points.at(-1)!;
      assert.deepEqual([h.where(ship).x, h.where(ship).y], [end[0], end[1]]);
    });
});

describe('High Seas on the real maps: the deep sea', { skip }, () => {
  test('deep water is deep: fishing there, the fabled net, its sea creatures and Osiredon', async () => {
    const h = await realSeas();
    const { s, being, service } = h;
    const fishing = service<{
      openSea(map: number, x: number, y: number): boolean;
      isDeepWater(at: { map: number; x: number; y: number }): boolean;
    }>('fishing');
    // The open sea between Britain and Trinsic; the Britain bay by the shore is not open sea.
    assert.equal(fishing.openSea(0, 1900, 1750), true);
    assert.equal(fishing.isDeepWater({ map: 1, x: 1900, y: 1750 }), true);
    assert.equal(fishing.openSea(0, 1500, 1800), false);
    assert.equal(fishing.isDeepWater({ map: 0, x: 1400, y: 1700 }), false, 'Britain is dry land');

    const fisher = h.person(1, 'Fisher', 0, 1900, 1790);
    h.launch(fisher, 'tokuno ship deed', { x: 1900, y: 1760 });
    // Fishing over the side: the deep sea's catch.
    const pole = s.give(fisher, 0x0dc0);
    s.scripts.use(fisher, pole);
    const before = being(fisher).pack!.contents().length;
    withLuck(0.3, () => {
      s.pick(fisher, { x: fisher.x + 4, y: fisher.y });
      s.clock.advance(8_100);
    });
    assert.ok(!s.clilocs(fisher).includes(500978), 'it is water to fish in');
    assert.ok(
      being(fisher).pack!.contents().length > before || s.clilocs(fisher).includes(503170),
      'something comes up',
    );
    // A fabled net cast into the deep: sea creatures come up about it, in the water.
    const net = being(fisher).give('fabled fishing net', 1)!;
    s.scripts.use(fisher, s.world.items.get(net.serial)!);
    const cast = { x: fisher.x + 5, y: fisher.y };
    withSeed(4, () => s.pick(fisher, cast));
    assert.ok(s.clilocs(fisher).includes(1010487), 'You plunge the net into the sea...');
    withSeed(6, () => s.clock.advance(20_000));
    const risen = s.world
      .mobilesInRange(0, cast.x, cast.y, 4)
      .filter((m) => m.npc && h.boats().shipOf(being(m)) === undefined);
    assert.ok(risen.length >= 4, `${risen.length} sea creatures came up`);
    for (const m of risen)
      assert.ok(
        WATER_LAND.has(s.world.map(0).tiles!.landId(m.x, m.y)),
        `${m.name} is in the water at ${m.x}, ${m.y}`,
      );
    // And Osiredon, raised in the deep.
    const bosses = service<{
      raiseOsiredon(at: { map: number; x: number; y: number; z: number }, by: Being): boolean;
    }>('sea-bosses');
    assert.equal(
      bosses.raiseOsiredon({ map: 0, x: cast.x, y: cast.y + 3, z: -5 }, being(fisher)),
      true,
    );
    assert.ok(
      s.world.mobilesInRange(0, cast.x, cast.y + 3, 1).some((m) => m.npc?.kind === 'osiredon'),
    );
  });

  test('the Oracle of the Sea finds Charybdis in open sea on Felucca and Trammel', async () => {
    const h = await realSeas();
    const { s, being, service } = h;
    const fishing = service<{ openSea(map: number, x: number, y: number): boolean }>('fishing');
    const bosses = service<{
      staff(action: string): unknown;
      status(): { charybdis: { map: number; x: number; y: number } | null };
    }>('sea-bosses');
    for (const [facet, seed] of [
      [0, 1],
      [1, 2],
      [0, 3],
    ] as const) {
      bosses.staff('reset-charybdis');
      const seeker = h.person(10 + seed, 'Seeker', facet, 1500, 1620);
      const oracle = being(seeker).give('oracle of the sea', 1)!;
      withSeed(seed, () => s.scripts.use(seeker, s.world.items.get(oracle.serial)!));
      const found = bosses.status().charybdis!;
      assert.ok(found, 'found');
      assert.equal(found.map, facet);
      assert.ok(
        fishing.openSea(facet, found.x + 5, found.y + 5),
        `open sea at ${found.x + 5}, ${found.y + 5}`,
      );
    }
  });
});

describe('High Seas on the real maps: the sea bosses’ places and the Sea Market', { skip }, () => {
  test("Corgul's altar, his island and its people stand where the real maps have them", async () => {
    const h = await realSeas();
    const { s, service } = h;
    for (const facet of [0, 1]) {
      // His altar, on the ground east of Minoc's mountains.
      assert.equal(s.world.standableZ(facet, 2453, 865), 0, 'the altar stands on the ground');
      // The island: land at its middle and his spot, the sea all about.
      assert.equal(s.world.standableZ(facet, 6431, 1236), 10, "Corgul's spot");
      for (const [x, y, z] of [
        [6447, 1262, 10],
        [6424, 1279, 10],
        [6406, 1250, 10],
        [6423, 1220, 10],
        [6461, 1237, 10],
      ] as const)
        assert.equal(s.world.standableZ(facet, x, y), z, `his people at ${x}, ${y}`);
      for (let i = 0; i < 186; i += 6)
        for (const [x, y] of [
          [6337 + i, 1156],
          [6337 + i, 1341],
          [6337, 1156 + i],
          [6522, 1156 + i],
        ])
          assert.ok(openWater(s.world, facet, x!, y!), `the sea about the island at ${x}, ${y}`);
      // Where those left on the island are put ashore.
      for (const [x, y] of [
        [2125, 3090],
        [2149, 3119],
      ] as const)
        assert.notEqual(s.world.standableZ(facet, x, y), undefined, `ashore at ${x}, ${y}`);
    }
    // Wherever in its five stretches the island floats, the waters about it are open sea.
    for (const [x, y, w, h] of WARP_STRETCHES)
      for (const [px, py] of [
        [x, y],
        [x + w - 1, y],
        [x, y + h - 1],
        [x + w - 1, y + h - 1],
        [x + w / 2, y + h / 2],
      ] as const)
        for (const facet of [0, 1]) {
          let open = 0;
          let tried = 0;
          for (let i = 0; i < ISLAND.size; i += 6)
            for (let j = 0; j < ISLAND.size; j += 6) {
              tried++;
              if (openWater(s.world, facet, px - 93 + i, py - 93 + j)) open++;
            }
          // Most of them: the south-western corner of the stretch east of Britain reaches a little ashore.
          assert.ok(openWater(s.world, facet, px, py), `open sea at ${px}, ${py} on ${facet}`);
          assert.ok(
            open / tried >= 0.7,
            `the island's waters about ${px}, ${py} on ${facet}: ${open} of ${tried} open`,
          );
        }
    const bosses = service<{ placeAltars(): number }>('sea-bosses');
    assert.equal(bosses.placeAltars(), 2, 'an altar on each facet');
    for (const facet of [0, 1])
      assert.ok(
        s.world.items
          .at(facet, 2453, 865)
          .some((item) => s.scripts.thing(item).kind === 'corgul altar'),
        `the altar on ${facet}`,
      );
  });

  test("with the island's map aboard, a galleon sails into its waters, onto the island's sea and away again", async () => {
    const h = await realSeas();
    const { s, being, service } = h;
    const bosses = service<{
      placeAltars(): number;
      status(): {
        altars: { map: number; state: string; island: { x: number; y: number } | null }[];
      };
    }>('sea-bosses');
    bosses.placeAltars();
    const altar = s.world.items
      .at(0, 2453, 865)
      .find((item) => s.scripts.thing(item).kind === 'corgul altar')!;
    const giver = h.person(1, 'Giver', 0, 2453, 866);
    const offering = being(giver).give('treasure map', 1)!;
    const atlas = being(giver).give('map of the world', 1)!;
    s.scripts.use(giver, altar);
    s.pick(giver, s.world.items.get(offering.serial)!);
    s.scripts.use(giver, altar);
    withSeed(8, () => s.pick(giver, s.world.items.get(atlas.serial)!));
    const pin = bosses.status().altars.find((one) => one.map === 0)!.island!;
    assert.ok(pin, 'Corgul is raised and his island marked');
    // The waters about the pin: a galleon just west of them, edging east into them.
    const rect = { x: pin.x - ISLAND.size / 2, y: pin.y - ISLAND.size / 2 };
    const start = { x: rect.x - 1, y: pin.y };
    s.world.relocate(giver, { map: 0, x: start.x, y: start.y + 40, z: -5 });
    const ship = h.launch(giver, 'tokuno ship deed', start, 4);
    s.say(giver, 'forward one');
    const onIsland = (at: { x: number; y: number }) =>
      at.x >= ISLAND.x &&
      at.y >= ISLAND.y &&
      at.x < ISLAND.x + ISLAND.size &&
      at.y < ISLAND.y + ISLAND.size;
    s.clock.advance(3_000);
    // Carried to the island's sea, a little within it: and left there, not carried back at once.
    const landed = h.where(ship);
    assert.ok(onIsland(landed), `carried to the island (${landed.x}, ${landed.y})`);
    assert.ok(landed.x >= ISLAND.x + 2, 'clear of its edge');
    assert.equal(landed.y, ISLAND.y + (pin.y - rect.y), 'as far along it as it came in');
    for (let i = 0; i < 10; i++) {
      s.clock.advance(1_000);
      assert.deepEqual(h.where(ship), { ...landed, moving: false }, 'and there it stays');
    }
    // Come about and away west at full speed: carried back, just west of the waters about the pin, and sailing on.
    s.say(giver, 'come about');
    s.clock.advance(5_000);
    assert.equal(h.where(ship).facing, 3, 'facing west');
    s.say(giver, 'forward');
    s.clock.advance(4_000);
    const back = h.where(ship);
    assert.ok(
      back.x < rect.x && back.x >= rect.x - 20,
      `carried back west of the waters (${back.x})`,
    );
    assert.equal(back.y, landed.y - ISLAND.y + rect.y);
    s.say(giver, 'forward');
    for (let i = 0; i < 6; i++) {
      s.clock.advance(1_000);
      assert.ok(h.where(ship).x < rect.x, 'not carried off again');
    }
  });

  test("the Sea Market's people stand on its docks, as do the docks alchemists by the towns'; its crates go in its warehouse", async () => {
    const h = await realSeas();
    const { s, service } = h;
    const market = service<{ place(): number }>('sea-market');
    // Thirteen on each facet: the dockmaster, shipwright and boat painter, two crab fishers, the tavern keeper and the officer, and a docks alchemist at the market and by five towns' docks (Britain's and Moonglow's came with Endless Journey, Publish 104).
    market.place();
    const placed = [...s.world.spawners.values()];
    assert.equal(placed.length, 26);
    for (const one of placed) {
      const ground = s.world.standableZ(one.map, one.x, one.y);
      assert.equal(
        one.z,
        ground,
        `the ${one.kind} at ${one.x}, ${one.y} on ${one.map} stands on what is there`,
      );
      assert.ok(
        one.z >= -3 && one.z <= 0,
        `the ${one.kind} at ${one.x}, ${one.y} is on the docks (${one.z})`,
      );
      const tiles = s.world.map(one.map).tiles!;
      assert.ok(
        tiles.staticsAt(one.x, one.y).some((fixed) => !isWaterStatic(fixed.id)),
        `the ${one.kind} at ${one.x}, ${one.y} stands on planks, not the sea`,
      );
    }
    // The people come.
    withSeed(2, () => s.clock.advance(5_000));
    for (const facet of [0, 1]) {
      const near = s.world.mobilesInRange(facet, 4551, 2330, 60).filter((m) => m.npc);
      assert.ok(near.length >= 8, `${near.length} of the Sea Market's people on ${facet}`);
      for (const m of near)
        assert.equal(
          m.z,
          s.world.standableZ(facet, m.x, m.y),
          `${m.name} at ${m.x}, ${m.y}, ${m.z}`,
        );
      // The bounty board, by the officer.
      assert.ok(s.world.items.at(facet, 4544, 2298).length > 0, `the bounty board on ${facet}`);
      // The dockmaster's warehouse has room for his crates.
      for (let x = 4561; x < 4569; x++)
        for (let y = 2298; y < 2303; y++)
          assert.notEqual(
            s.world.standableZ(facet, x, y),
            undefined,
            `the warehouse at ${x}, ${y}`,
          );
    }
  });
});
