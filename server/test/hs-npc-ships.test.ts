import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import { system, type Being, type Creature, type Thing } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { TileMatrix } from '../src/world/tile-matrix.ts';
import { BOAT_TYPES, type BoatType } from '../scripts/game/world/_ships.ts';
import {
  CAPTURED_REWARDS,
  ZONES,
  directionOf,
  mayBind,
  nameArgs,
  pirateName,
  shares,
  shootSeconds,
  shouldMove,
  steerFor,
} from '../scripts/game/features/npc-ships/_data.ts';
import { scene, withLuck } from './support/scene.ts';
import { FLOOR, GRASS, SIZE, WATER, testTerrain } from './support/terrain.ts';

/**
 * High Seas' pirate and merchant ships (part 4): the reckonings of their
 * steering, guns, names and bounties; a ship put out with its captain, crew,
 * cannons and hold; its captain hunting a player's galleon and firing on it;
 * a ship struck turning on whoever fired; its sinking once its captain is
 * dead; the bounty board and the Sea Market's talk; the officer's quest,
 * binding a captain alive or proving one dead, and the rewards; the Orc
 * ship's plans; and the panel's and API's hand on it all.
 *
 * On a sea of the test's own (water at -5, grass at the west edge), with the
 * Orc, Gargoyle and Tokuno galleons' multis laid out by their kinds' own
 * fittings.
 */

const typeOf = (deed: string): BoatType => BOAT_TYPES.find((type) => type.deed === deed)!;
const ORC = typeOf('orc ship deed');
const TOKUNO = typeOf('tokuno ship deed');
const GARGOYLE = typeOf('gargoyle ship deed');
type Part = [itemId: number, x: number, y: number, z: number, flags: number];
const turn = (x: number, y: number, facing: number): [number, number] => {
  let [a, b] = [x, y];
  for (let i = 0; i < facing; i++) [a, b] = [-b, a];
  return [a, b];
};

/** A galleon's multis, by its kind's fittings: its deck, mast, ropes, wheel, hold and pads, each stage and facing. */
function galleonMultis(type: BoatType, into: Map<number, Part[]>): void {
  const ys = [
    ...(type.cannons ?? []).map(([, y]) => y),
    type.holdAt![1],
    type.holdPieces![3],
    type.wheel![3],
    -2,
  ];
  const [low, high] = [Math.min(...ys) - 1, Math.max(...ys) + 1];
  for (let stage = 0; stage < 3; stage++)
    for (let facing = 0; facing < 4; facing++) {
      const parts: Part[] = [];
      for (let x = -2; x <= 2; x++)
        for (let y = low; y <= high; y++) parts.push([FLOOR, ...turn(x, y, facing), 0, 1]);
      const fit = (graphic: number, x: number, y: number, z = 0): void =>
        void parts.push([graphic, ...turn(x, y, facing), z, 0]);
      fit(37579, 0, 0);
      fit(0x14fa, 2, -2, 7);
      fit(0x14fa, -2, -2, 7);
      fit(37650, type.wheel![0], type.wheel![1], 1);
      fit(37239, type.holdAt![0], type.holdAt![1]);
      (type.cannons ?? []).forEach(([x, y], i) => fit(37324 + i, x, y));
      into.set(type.multi + stage * 4 + facing, parts);
    }
}

function mulFiles(multis: Map<number, Part[]>): { index: Buffer; data: Buffer } {
  const top = Math.max(...multis.keys()) + 1;
  const index = Buffer.alloc(top * 12);
  for (let i = 0; i < top; i++) index.writeInt32LE(-1, i * 12);
  const chunks: Buffer[] = [];
  let offset = 0;
  for (const [id, parts] of [...multis].sort((a, b) => a[0] - b[0])) {
    const data = Buffer.alloc(parts.length * 16);
    parts.forEach(([itemId, x, y, z, flags], i) => {
      data.writeUInt16LE(itemId, i * 16);
      data.writeInt16LE(x, i * 16 + 2);
      data.writeInt16LE(y, i * 16 + 4);
      data.writeInt16LE(z, i * 16 + 6);
      data.writeUInt32LE(flags, i * 16 + 8);
    });
    index.writeInt32LE(offset, id * 12);
    index.writeInt32LE(data.length, id * 12 + 4);
    chunks.push(data);
    offset += data.length;
  }
  return { index, data: Buffer.concat(chunks) };
}

/** Water at -5 everywhere, but grass at the west edge (x 0 to 6). */
function sea(): TileMatrix {
  const blocks = SIZE >> 3;
  const land = Buffer.alloc(blocks * blocks * 196);
  for (let x = 0; x < SIZE; x++)
    for (let y = 0; y < SIZE; y++) {
      const cell = ((x >> 3) * blocks + (y >> 3)) * 196 + 4 + ((y & 7) * 8 + (x & 7)) * 3;
      land.writeUInt16LE(x <= 6 ? GRASS : WATER, cell);
      land.writeInt8(x <= 6 ? 0 : -5, cell + 2);
    }
  const staticIndex = Buffer.alloc(blocks * blocks * 12);
  for (let block = 0; block < blocks * blocks; block++) staticIndex.writeInt32LE(-1, block * 12);
  return new TileMatrix(SIZE, land, staticIndex, Buffer.alloc(0));
}

interface NpcApi {
  spawn(
    sort: 'pirate' | 'merchant',
    at: { map: number; x: number; y: number },
    zone?: string,
  ): number | undefined;
  isNpcShip(ship: number): boolean;
  useBoard(board: Thing, by: Being): void;
  nameLine(who: Being): { cliloc: number; args?: string } | undefined;
  status(): {
    ships: Record<string, unknown>[];
    bounties: { captain: number; bounty: number }[];
    hunts: { hunter: number; captive: unknown }[];
    zones: { key: string; ships: number }[];
  };
  staff(action: Record<string, unknown>): string | { error: string };
  describeShip(ship: number): Record<string, unknown> | undefined;
  planLines(plans: Thing): { cliloc: number; args?: string }[];
}
interface BoatsApi {
  describe(ship: number): Record<string, unknown>;
  shipInfo(ship: number): { facing: number; owner: number; x: number; y: number } | undefined;
  holdOf(ship: number): number | undefined;
  holdProblem(hold: Thing, by: Being): string | number | undefined;
  isEnemy(ship: number, other: Being | number): boolean;
  isMoving(ship: number): boolean;
  setHits(ship: number, hits: number): void;
  sinkShip(ship: number): void;
  shipOf(who: Being): number | undefined;
}

async function harbour(era: 'hs' | 'sa' = 'hs') {
  const s = scene();
  s.world.tileData = testTerrain().data;
  s.world.map(0).tiles = sea();
  // The grass at the west edge is the Sea Market's, for its people's talk.
  s.scripts.builtin(
    system('test-sea-market', ({ region }) =>
      region('the Sea Market', [[0, 30, 7, 10]], { map: 0 }),
    ),
  );
  const multis = new Map<number, Part[]>();
  for (const type of [ORC, GARGOYLE, TOKUNO]) galleonMultis(type, multis);
  const { index, data } = mulFiles(multis);
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const npc = () => s.world.services.get('npc-ships') as unknown as NpcApi;
  const boats = () => s.world.services.get('boats') as unknown as BoatsApi;
  const cannons = () =>
    s.world.services.get('cannons') as unknown as {
      of(ship: number): number[];
      arm(ship: number, size: 'light' | 'heavy'): number;
      ready(cannon: number, sort?: string): boolean;
      fire(cannon: number, by?: Being): boolean;
    };
  const press = (m: Mobile, button: number, kind?: number): void => {
    const open = kind
      ? [...m.gumps].find(([, g]) => g.typeId === kind)
      : [...m.gumps.entries()].at(-1);
    assert.ok(open, `${m.name} has no window open`);
    answerGump(m, open[0], open[1].typeId, { button, switches: [], text: new Map() });
  };
  /** Puts a player's Tokuno galleon on the water facing north. */
  const launch = (m: Mobile, at: { x: number; y: number }) => {
    const made = being(m).give('tokuno ship deed', 1)!;
    s.scripts.use(m, s.world.items.get(made.serial)!);
    press(m, 2);
    s.pick(m, at);
    return [...s.world.houses.values()].at(-1)!;
  };
  const aboard = (m: Mobile, x: number, y: number) => s.world.relocate(m, { x, y, z: -5 });
  const holdOf = (ship: number): Thing =>
    s.scripts.thing(s.world.items.get(boats().holdOf(ship)!)!);
  const creature = (serial: number): Creature =>
    s.scripts.being(s.world.mobiles.get(serial)!) as Creature;
  const carried = (m: Mobile): Thing[] => {
    const all: Thing[] = [];
    const look = (inside: Thing | undefined): void => {
      for (const one of inside?.contents() ?? []) {
        all.push(one);
        if (one.isContainer) look(one);
      }
    };
    look(being(m).pack);
    return all;
  };
  return { s, being, npc, boats, cannons, press, launch, aboard, holdOf, creature, carried };
}

describe('High Seas NPC ships: the reckonings', () => {
  test('steering for and away from a point; the guns, names, shares and zones', () => {
    // Bearings as ServUO reckons them: a third off the axis is still the axis.
    assert.equal(directionOf(0, -10), 0);
    assert.equal(directionOf(10, 3), 2);
    assert.equal(directionOf(10, 4), 3);
    assert.equal(directionOf(-5, 5), 5);
    // Facing north, a point to the east: a pirate turns to starboard; ahead, it sails; astern, to port.
    assert.deepEqual(steerFor(0, { x: 0, y: 0 }, { x: 20, y: 0 }, true), { turn: 1 });
    assert.deepEqual(steerFor(0, { x: 0, y: 0 }, { x: 0, y: -20 }, true), { sail: 0 });
    assert.deepEqual(steerFor(0, { x: 0, y: 0 }, { x: 10, y: -10 }, true), { sail: 1 });
    assert.deepEqual(steerFor(0, { x: 0, y: 0 }, { x: 0, y: 20 }, true), { turn: -1 });
    assert.deepEqual(
      steerFor(1, { x: 0, y: 0 }, { x: 20, y: 0 }, true),
      { sail: 0 },
      'facing east, it is ahead',
    );
    // A merchant runs: what is astern it sails from; what is ahead it turns its stern to.
    assert.deepEqual(steerFor(0, { x: 0, y: 0 }, { x: 0, y: 20 }, false), { sail: 0 });
    assert.deepEqual(steerFor(0, { x: 0, y: 0 }, { x: 0, y: -20 }, false), { turn: -1 });
    assert.equal(steerFor(0, { x: 5, y: 5 }, { x: 5, y: 5 }, true), undefined);
    assert.equal(shouldMove('pirate', 9), false);
    assert.equal(shouldMove('pirate', 20), true);
    assert.equal(shouldMove('pirate', 36), false);
    assert.equal(shouldMove('merchant', 24), true);
    assert.equal(shouldMove('merchant', 25), false);
    // Twenty seconds, less two and a half a crewman, and up to three more.
    assert.equal(shootSeconds(0, 0), 20);
    assert.equal(shootSeconds(4, 0), 10);
    assert.equal(shootSeconds(4, 0.99), 13);
    // A pirate's name: one time in ten a murderer's of the shard.
    const plain = pirateName([0, 0.5, 0.2, 0], ['Rotgut']);
    assert.deepEqual(plain, { adjective: 1116631, noun: 1116661, name: 1116671 });
    assert.equal(nameArgs(plain), '#1116631\t#1116661\t#1116671');
    assert.equal(pirateName([0, 0, 0.95, 0], ['Rotgut']).name, 'Rotgut');
    assert.equal(pirateName([0, 0, 0.95, 0], []).name, 1116671, 'none to choose from');
    assert.equal(shares(9000, 1), 9000);
    assert.equal(shares(9000, 4), 2250);
    assert.equal(mayBind(500, 5000), true);
    assert.equal(mayBind(501, 5000), false);
    assert.equal(CAPTURED_REWARDS.filter((one) => one === 'ruined ship plans').length, 2);
    // Pirates and merchants on Felucca and Trammel from Publish 68; Tokuno's waters from Publish 76.
    assert.equal(ZONES.length, 10);
    assert.deepEqual(
      ZONES.filter((zone) => zone.map === 4).map((zone) => [zone.sort, zone.publish]),
      [
        ['pirate', 76],
        ['merchant', 76],
      ],
    );
    assert.equal(ZONES.filter((zone) => zone.sort === 'pirate').length, 5);
  });
});

describe('High Seas NPC ships: at sea', () => {
  test('a pirate ship is put out with its captain, crew, cannons and a full hold', async () => {
    const h = await harbour();
    const { s, npc, boats, cannons } = h;
    const ship = withLuck(0, () => npc().spawn('pirate', { map: 0, x: 30, y: 35 }))!;
    assert.ok(ship !== undefined);
    const described = boats().describe(ship);
    assert.equal(described['kind'], 'Orc ship');
    const record = npc().describeShip(ship)!;
    const captain = h.creature((record['captain'] as { serial: number }).serial);
    assert.equal(captain.kind, 'piratecaptain');
    assert.equal(described['owner'], captain.serial, "the captain's own ship");
    assert.match(captain.name, /the dread pirate$/);
    assert.equal(record['crew'], 3, 'three crew at the least');
    assert.equal(record['bounty'], 1000);
    assert.deepEqual(record['pirateName'], { adjective: 1116631, noun: 1116651, name: 1116671 });
    assert.deepEqual(npc().nameLine(captain), {
      cliloc: 1116690,
      args: '#1116631\t#1116651\t#1116671',
    });
    const crew = s.world.mobiles.get(captain.serial)!;
    const near = s.world
      .mobilesInRange(0, crew.x, crew.y, 3)
      .filter((one) => one.npc?.kind === 'orcishcrewmage');
    assert.equal(near.length, 3, 'the crew about the middle of the deck');
    assert.ok(near.some((one) => one.name.endsWith('the orc captain')));
    // A cannon on each of the Orc galleon's seven pads.
    assert.equal(cannons().of(ship).length, 7);
    // The hold.
    const hold = h.holdOf(ship);
    const kinds = hold.contents().map((one) => one.kind ?? one.graphic);
    for (const kind of [
      'swab',
      'ramrod',
      'matches',
      'fuse cord',
      'light powder charge',
      'heavy grapeshot',
      'iron wire',
      'ore',
      'heavy ship cannon deed',
      'permanent boat paint',
      'refinement component',
      'treasure map',
    ])
      assert.ok(kinds.includes(kind), `the hold has ${kind}`);
    assert.equal(hold.gold, 5000);
    // How many of a look the hold has, in piles or singly (this test's tiles do not pile).
    const total = (graphic: number): number =>
      hold
        .contents()
        .filter((one) => one.graphic === graphic)
        .reduce((sum, one) => sum + one.amount, 0);
    assert.ok(total(0x1bd7) > 0, 'boards');
    assert.ok(total(0x1081) > 0, 'leather');
    assert.ok(total(0x19b9) > 0, 'iron ore');
    const map = hold.contents().find((one) => one.kind === 'treasure map')!;
    assert.equal(map.data['level'], 7, 'a seventh level map');
    assert.equal(total(0x097b), 5, 'five fish steaks');
    assert.equal(hold.contents().find((one) => one.graphic === 0x097b)?.name, 'Spiced Salmon');
    // A liquor smuggler's cache: its jugs and bottles, and the smugglers' own liquor.
    const cache = hold.contents().find((one) => one.graphic === 3644)!;
    assert.ok(cache, "a smuggler's cache");
    assert.deepEqual(cache.data['nameLine'], { cliloc: 1150042 });
    const drinks = cache.contents();
    assert.equal(drinks.length, 17, 'fifteen drinks at the least, and two of the liquors');
    assert.equal(drinks.filter((one) => one.data['nameLine'] === undefined).length, 15);
    assert.ok(
      drinks.every((one) =>
        ['ale', 'cider', 'liquor', 'wine'].includes(String(one.data['content'])),
      ),
    );
    const whiskey = drinks.find((one) => one.data['nameLine'] !== undefined)!;
    assert.deepEqual(
      [
        whiskey.graphic,
        whiskey.hue,
        whiskey.data['content'],
        whiskey.data['quantity'],
        whiskey.data['nameLine'],
      ],
      [2504, 692, 'liquor', 5, { cliloc: 1150020 }],
      'Apple Isle Whiskey',
    );
    const revamp = s.world.services.get('loot-revamp') as unknown as {
      state(thing: Thing): unknown;
      sortOf(thing: Thing): string | undefined;
    };
    const magic = hold.contents().filter((one) => revamp.sortOf(one) !== undefined);
    assert.equal(magic.length, 7, 'seven magic things at the least');
    assert.ok(
      magic.every((one) => revamp.state(one) !== undefined),
      'each of the random item generator',
    );
    // Anyone's enemy, its hold anyone's.
    const stranger = s.person(5, 'Stranger', 30, 36);
    h.aboard(stranger, 30, 36);
    assert.equal(boats().isEnemy(ship, h.being(stranger)), true);
    assert.equal(boats().holdProblem(hold, h.being(stranger)), undefined);
    assert.ok(
      s.events.some((event) => event.type === 'npc-ships.spawned' && event.data['ship'] === ship),
    );
  });

  test("a merchant's ship: a Gargoyle or Tokuno galleon, innocent crew, and the dye tub now and then", async () => {
    const h = await harbour();
    const ship = withLuck(0, () => h.npc().spawn('merchant', { map: 0, x: 30, y: 35 }))!;
    assert.equal(h.boats().describe(ship)['kind'], 'Gargoyle ship');
    const record = h.npc().describeShip(ship)!;
    const captain = h.creature((record['captain'] as { serial: number }).serial);
    assert.equal(captain.kind, 'merchantcaptain');
    assert.equal(record['bounty'], null);
    const kinds = h
      .holdOf(ship)
      .contents()
      .map((one) => one.kind);
    assert.ok(kinds.includes('white cloth dye tub'));
    assert.ok(!kinds.includes('treasure map'), "a merchant's hold has no map");
  });

  test('the captain steers for the galleon of whoever he fights, and its cannons fire on it', async () => {
    const h = await harbour();
    const { s, npc, boats } = h;
    const hunter = s.person(1, 'Hunter', 44, 60);
    const ours = h.launch(hunter, { x: 52, y: 35 });
    h.aboard(hunter, 52, 36);
    const ship = withLuck(0.9, () => npc().spawn('pirate', { map: 0, x: 28, y: 35 }))!;
    const captainSerial = (npc().describeShip(ship)!['captain'] as { serial: number }).serial;
    const captain = h.creature(captainSerial);
    captain.attack(h.being(hunter));
    s.clock.advance(1100);
    // Twenty-four tiles to the east: it turns to starboard to face it.
    assert.equal(boats().shipInfo(ship)!.facing, 1);
    s.clock.advance(2500);
    assert.equal(boats().isMoving(ship), true, 'and sails for it');
    assert.equal(npc().describeShip(ship)!['fighting'], 'Hunter');

    // Brought broadside within reach: it heaves to and fires.
    boats().sinkShip(ship);
    const second = withLuck(0.9, () => npc().spawn('pirate', { map: 0, x: 44, y: 35 }))!;
    const other = h.creature((npc().describeShip(second)!['captain'] as { serial: number }).serial);
    other.attack(h.being(hunter));
    const before = boats().describe(ours.serial)['hits'] as number;
    s.clock.advance(4000);
    assert.equal(boats().isMoving(second), false, 'near enough: it heaves to');
    assert.ok(
      (boats().describe(ours.serial)['hits'] as number) < before,
      'its shot strikes our hull',
    );
    assert.ok(
      s.events.some((event) => event.type === 'cannons.fired' && event.data['by'] === null),
    );
  });

  test('a ship struck turns its crew on whoever fired; without its captain it sinks in fifteen minutes', async () => {
    const h = await harbour();
    const { s, npc, boats, cannons } = h;
    const gunner = s.person(1, 'Gunner', 44, 60);
    const ours = h.launch(gunner, { x: 42, y: 35 });
    h.aboard(gunner, 42, 36);
    cannons().arm(ours.serial, 'heavy');
    const ship = withLuck(0.9, () => npc().spawn('merchant', { map: 0, x: 34, y: 35 }))!;
    const record = npc().describeShip(ship)!;
    const captain = h.creature((record['captain'] as { serial: number }).serial);
    assert.equal(captain.target, undefined, 'a merchant fights only those who set on him');
    // Our port cannons, facing west, at the merchant.
    const port = cannons()
      .of(ours.serial)
      .map((serial) => s.world.items.get(serial)!)
      .filter((item) => (item.place as { x?: number }).x === 40);
    assert.ok(port.length > 0);
    for (const one of port) cannons().ready(one.serial);
    withLuck(0, () => {
      cannons().fire(port[0]!.serial, h.being(gunner));
      s.clock.advance(2600);
    });
    assert.ok((boats().describe(ship)['hits'] as number) < 140000);
    assert.equal(
      h.creature(captain.serial).target?.serial,
      gunner.serial,
      'the captain turns on the gunner',
    );

    // The captain dies: the ship is left fifteen minutes, then sinks with what is left of its crew.
    captain.slay(h.being(gunner));
    s.clock.advance(1100);
    assert.ok(npc().describeShip(ship)!['sinksAt'], 'it will sink');
    // When it sinks is kept by the world's clock, which moves on with the game's here.
    const realNow = Date.now;
    const from = realNow();
    let ahead = 0;
    Date.now = () => from + ahead;
    try {
      for (let i = 0; i < 15 * 60 + 2; i++) {
        ahead += 1000;
        s.clock.advance(1000);
      }
    } finally {
      Date.now = realNow;
    }
    assert.equal(npc().isNpcShip(ship), false);
    assert.equal(s.world.houses.has(ship), false, 'gone down');
    assert.ok(s.events.some((event) => event.type === 'npc-ships.sunk'));
  });

  test('a ship saved without its people (none outlasts the server) is crewed again as the scripts start; one whose captain was killed goes on sinking', async () => {
    const h = await harbour();
    const { s, npc } = h;
    const sailing = withLuck(0.9, () => npc().spawn('pirate', { map: 0, x: 28, y: 35 }))!;
    const sinking = withLuck(0.9, () => npc().spawn('merchant', { map: 0, x: 44, y: 35 }))!;
    const before = npc().describeShip(sailing)!;
    const name = before['pirateName'];
    // The merchant's captain killed: his ship is to sink.
    h.creature((npc().describeShip(sinking)!['captain'] as { serial: number }).serial).slay();
    s.clock.advance(1100);
    assert.ok(npc().describeShip(sinking)!['sinksAt']);
    // The server goes down: no creature is kept, though the ships are.
    for (const mobile of [...s.npcs.npcs])
      if ([sailing, sinking].includes(h.being(mobile).data['npcShip'] as number))
        s.npcs.remove(mobile);
    await s.scripts.load(null);
    s.clock.advance(100);
    const after = npc().describeShip(sailing)!;
    const captain = after['captain'] as { serial: number } | null;
    assert.ok(captain && s.world.mobiles.has(captain.serial), 'a captain aboard again');
    assert.notEqual(captain.serial, (before['captain'] as { serial: number }).serial);
    assert.ok((after['crew'] as number) >= 3, 'and a crew');
    assert.equal(after['sinksAt'], null, 'not sinking');
    assert.deepEqual(after['pirateName'], name, 'the same pirate, by name');
    s.clock.advance(5000);
    assert.equal(npc().isNpcShip(sailing), true, 'still at sea');
    assert.ok(npc().describeShip(sinking)!['sinksAt'], 'the merchant still sinks');
  });

  test('through a restart a ship keeps its people, as they are saved: no second crew, and it sails on', async () => {
    const h = await harbour();
    const { s, npc } = h;
    const ship = withLuck(0.9, () => npc().spawn('pirate', { map: 0, x: 28, y: 35 }))!;
    const before = npc().describeShip(ship)!;
    const captain = (before['captain'] as { serial: number }).serial;
    const people = () =>
      [...s.world.mobiles.values()]
        .filter((m) => m.npc)
        .map((m) => m.serial)
        .sort();
    const aboard = people();

    const again = s.restart();
    again.world.tileData = s.world.tileData;
    again.world.map(0).tiles = s.world.map(0).tiles;
    again.world.multis = s.world.multis;
    again.scripts.attach({ houses: new HouseSystem(again.world, again.loop) });
    await again.scripts.load(null);
    assert.deepEqual(again.scripts.errors, []);
    const service = () => again.world.services.get('npc-ships') as unknown as NpcApi;
    again.clock.advance(100);
    const after = service().describeShip(ship)!;
    assert.equal((after['captain'] as { serial: number }).serial, captain, 'the same captain');
    assert.deepEqual(after['pirateName'], before['pirateName']);
    assert.equal(after['sinksAt'], null, 'not sinking');
    assert.deepEqual(
      [...again.world.mobiles.values()]
        .filter((m) => m.npc)
        .map((m) => m.serial)
        .sort(),
      aboard,
      'nobody made again',
    );
    again.clock.advance(5000);
    assert.equal(service().isNpcShip(ship), true, 'still at sea');
  });

  test('a ship is put out in its stretch of sea only where it has room to come about', async () => {
    const h = await harbour();
    const boats = h.s.world.services.get('boats') as unknown as {
      launchFor(
        deed: string,
        at: { map: number; x: number; y: number },
        facing?: number,
        roomToTurn?: boolean,
      ): number | undefined;
    };
    // Two tiles within the waters' western edge: room facing north, but none to turn east or west.
    const spot = { map: 0, x: 18, y: 32 };
    assert.equal(boats.launchFor('orc ship deed', spot, 0, true), undefined);
    assert.ok(boats.launchFor('orc ship deed', spot, 0) !== undefined, 'only to sail north');
    assert.ok(boats.launchFor('orc ship deed', { map: 0, x: 40, y: 32 }, 0, true) !== undefined);
  });

  test('sailing its course, a pirate steers round what is in its way, keeping to one side, and makes its point', async () => {
    const h = await harbour();
    const { s, npc, boats } = h;
    const ship = withLuck(0.9, () => npc().spawn('pirate', { map: 0, x: 30, y: 48 }))!;
    const service = boats() as unknown as Omit<BoatsApi, 'describe'> & {
      setCourse(ship: number, points: readonly (readonly [number, number])[]): void;
      followCourse(ship: number, slow?: boolean): void;
      describe(ship: number): { course: { nav: number } | null };
    };
    // Flotsam across its way, a little ahead of its bow.
    for (let x = 28; x <= 32; x++)
      s.world.items.create(0x1bd7, { kind: 'world', map: 0, x, y: 30, z: -5 });
    service.setCourse(ship, [[30, 24]]);
    service.followCourse(ship, true);
    const seen: { x: number; y: number }[] = [];
    for (let i = 0; i < 60 && service.describe(ship).course?.nav !== -1; i++) {
      s.clock.advance(1000);
      seen.push(service.shipInfo(ship)!);
    }
    assert.deepEqual(
      [service.shipInfo(ship)!.x, service.shipInfo(ship)!.y],
      [30, 24],
      'at its point',
    );
    assert.equal(service.describe(ship).course?.nav, -1, 'its course done');
    // Round to one side of it only.
    const sides = new Set(seen.map(({ x }) => Math.sign(x - 30)).filter((side) => side !== 0));
    assert.equal(sides.size, 1, 'it kept to one side');
  });

  test('the spawner puts a ship out in each open stretch of sea short of its number', async () => {
    const h = await harbour();
    // Only Felucca is open here, and its zones lie far off this little sea: nothing fits.
    assert.equal(h.npc().status().zones.length, 10);
    assert.match(String(h.npc().staff({ act: 'round' })), /0 ships put out/);
    assert.deepEqual(h.npc().staff({ act: 'spawn' }), { error: 'Say a zone, or a map, x and y.' });
    assert.match(
      String(h.npc().staff({ act: 'spawn', sort: 'merchant', map: 0, x: 30, y: 35 })),
      /merchant's ship/,
    );
    assert.match(String(h.npc().staff({ act: 'clear' })), /1 ship was sunk/);
  });

  test('before High Seas there are no pirates', async () => {
    const h = await harbour('sa');
    assert.equal(h.s.world.services.get('npc-ships'), undefined);
    assert.equal(h.s.scripts.engine.named('binding rope')?.kind, undefined);
  });
});

describe('High Seas NPC ships: the bounty quest', () => {
  async function hunt() {
    const h = await harbour();
    const { s } = h;
    const made = s.scripts.engine.makeCreature(
      'seamarketofficer',
      { map: 0, x: 3, y: 35, z: 0 },
      0,
    );
    assert.ok(made);
    const officer = s.world.mobiles.get(made.serial)!;
    const hunter = s.person(1, 'Hunter', 4, 35);
    /** A ship's crew taken away, so that a hunter may deal with its captain alone. */
    const disband = (ship: number): void => {
      for (const one of [...s.world.mobiles.values()]) {
        const who = s.scripts.being(one);
        if (one.npc && who.data['npcShip'] === ship && !who.kind.endsWith('captain'))
          s.scripts.engine.remove(who);
      }
    };
    return { ...h, officer, hunter, disband };
  }
  const QUEST_WINDOW = 0x5000 + 0x6d51;

  test('the officer wants a galleon; given one, the quest brings a rope and a pole at the bow', async () => {
    const h = await hunt();
    const { s, officer, hunter } = h;
    s.scripts.usedBeing(hunter, officer);
    assert.ok(s.clilocs(hunter).includes(1116751), 'bring a warship');
    const ours = h.launch(hunter, { x: 30, y: 35 });
    s.world.relocate(hunter, { x: 4, y: 35, z: 0 });
    h.boats().setHits(ours.serial, 10000);
    s.scripts.usedBeing(hunter, officer);
    assert.ok(s.clilocs(hunter).includes(1116752), 'your ship is a mess');
    h.boats().setHits(ours.serial, 100000);
    s.scripts.usedBeing(hunter, officer);
    h.press(hunter, 4, QUEST_WINDOW);
    const rope = h.carried(hunter).find((one) => one.kind === 'binding rope');
    assert.ok(rope, 'a binding rope');
    const pole = s.world.houses
      .get(ours.serial)!
      .fittings.map((serial) => s.world.items.get(serial)!)
      .find(
        (item) =>
          item.data?.props?.['ship'] === ours.serial &&
          s.scripts.thing(item).kind === 'binding pole',
      );
    assert.ok(pole, 'a binding pole on our galleon');
    assert.ok(pole.place.kind === 'world' && pole.place.y === 33, 'two tiles ahead of its middle');
    // Docking or losing the ship ends it.
    h.boats().sinkShip(ours.serial);
    s.clock.advance(2100);
    const quests = s.world.services.get('ml-quests') as unknown as {
      holds(who: Being, key: string): boolean;
    };
    assert.equal(quests.holds(h.being(hunter), 'professional bounty'), false);
    assert.equal(
      h.carried(hunter).some((one) => one.kind === 'binding rope'),
      false,
      'the rope goes with it',
    );
  });

  test('a beaten captain is bound beside the pole; brought in, the bounty is shared and something besides', async () => {
    const h = await hunt();
    const { s, officer, hunter, npc } = h;
    const ours = h.launch(hunter, { x: 44, y: 35 });
    s.world.relocate(hunter, { x: 4, y: 35, z: 0 });
    s.scripts.usedBeing(hunter, officer);
    h.press(hunter, 4, QUEST_WINDOW);
    const ship = withLuck(0.3, () => npc().spawn('pirate', { map: 0, x: 30, y: 35 }))!;
    h.disband(ship);
    const captain = h.creature((npc().describeShip(ship)!['captain'] as { serial: number }).serial);
    const bounty = npc().describeShip(ship)!['bounty'] as number;
    assert.deepEqual(
      npc()
        .status()
        .bounties.map((one) => one.captain),
      [captain.serial],
      'on the board',
    );
    // A helper of the hunter's party within nineteen tiles shares it.
    const helper = s.person(2, 'Helper', 31, 36);
    h.aboard(helper, 31, 36);
    const parties = s.world.services.get('parties') as unknown as {
      together(who: Being, other: number): boolean;
    };
    const together = parties.together;
    parties.together = (who, other) => (who.serial === 2 && other === 1) || together(who, other);
    h.aboard(hunter, captain.x + 1, captain.y);
    const rope = s.world.items.get(
      h.carried(hunter).find((one) => one.kind === 'binding rope')!.serial,
    )!;
    s.scripts.use(hunter, rope);
    s.pick(hunter, s.world.mobiles.get(captain.serial)!);
    assert.ok(s.clilocs(hunter).includes(1116756), 'too much fight left');
    captain.setHits(400);
    s.scripts.use(hunter, rope);
    s.pick(hunter, s.world.mobiles.get(captain.serial)!);
    assert.ok(s.clilocs(hunter).includes(1116721), 'binding him');
    s.clock.advance(2600);
    assert.equal(captain.data['captive'], true);
    assert.equal(h.boats().shipOf(captain), ours.serial, 'aboard our galleon');
    assert.ok(Math.abs(captain.y - 33) <= 1 && Math.abs(captain.x - 44) <= 1, 'beside the pole');
    assert.equal(captain.target, undefined, 'he fights no more');
    assert.ok(
      h.carried(hunter).every((one) => one.kind !== 'binding rope'),
      'the rope used',
    );
    // Nobody may harm him now.
    assert.notEqual(s.scripts.engine.forbidden('harm', h.being(helper), captain), undefined);
    // His ship goes down, with his crew; he, bound on ours, stays (Publish 68.1).
    assert.match(String(npc().staff({ act: 'sink', serial: ship })), /sunk/);
    assert.equal(s.world.mobiles.has(captain.serial), true, 'the captive stays');
    // Back to the officer: the quest is done.
    s.world.relocate(hunter, { x: 4, y: 35, z: 0 });
    s.clock.advance(2100);
    s.scripts.usedBeing(hunter, officer);
    const goldBefore = h.being(hunter).gold;
    const helperGold = h.being(helper).gold;
    withLuck(0, () => h.press(hunter, 8, QUEST_WINDOW));
    const each = Math.floor(bounty / 2);
    assert.equal(h.being(hunter).gold - goldBefore, each, 'a half share');
    assert.equal(h.being(helper).gold - helperGold, each);
    assert.ok(s.clilocs(hunter).includes(1149825));
    // The first of the captured rewards with the dice at nought: ruined ship plans.
    assert.ok(h.carried(hunter).some((one) => one.kind === 'ruined ship plans'));
    assert.ok(s.clilocs(hunter).includes(1149838));
    assert.equal(
      captain.gone || captain.dead || !s.world.mobiles.has(captain.serial),
      true,
      'the captive taken away',
    );
    assert.ok(
      s.events.some(
        (event) => event.type === 'npc-ships.rewarded' && event.data['captured'] === true,
      ),
    );
  });

  test('a captain killed leaves the hunter a death certificate, which pays his bounty', async () => {
    const h = await hunt();
    const { s, officer, hunter, npc } = h;
    h.launch(hunter, { x: 44, y: 35 });
    s.world.relocate(hunter, { x: 4, y: 35, z: 0 });
    s.scripts.usedBeing(hunter, officer);
    h.press(hunter, 4, QUEST_WINDOW);
    const ship = withLuck(0.3, () => npc().spawn('pirate', { map: 0, x: 30, y: 35 }))!;
    h.disband(ship);
    const captain = h.creature((npc().describeShip(ship)!['captain'] as { serial: number }).serial);
    const bounty = npc().describeShip(ship)!['bounty'] as number;
    h.aboard(hunter, captain.x + 1, captain.y);
    captain.slay(h.being(hunter));
    s.clock.advance(100);
    const certificate = h.carried(hunter).find((one) => one.kind === 'death certificate');
    assert.ok(certificate, 'a death certificate');
    assert.equal(certificate.data['bounty'], bounty);
    assert.deepEqual(npc().status().bounties, [], 'off the board');
    s.world.relocate(hunter, { x: 4, y: 35, z: 0 });
    s.clock.advance(2100);
    s.scripts.usedBeing(hunter, officer);
    const goldBefore = h.being(hunter).gold;
    h.press(hunter, 8, QUEST_WINDOW);
    assert.equal(h.being(hunter).gold - goldBefore, bounty, 'his bounty, not a fixed sum');
    assert.equal(
      h.carried(hunter).some((one) => one.kind === 'death certificate'),
      false,
      'the certificate handed in',
    );
  });

  test('a certificate put down once the officer has been told of it pays nothing', async () => {
    const h = await hunt();
    const { s, officer, hunter, npc } = h;
    h.launch(hunter, { x: 44, y: 35 });
    s.world.relocate(hunter, { x: 4, y: 35, z: 0 });
    s.scripts.usedBeing(hunter, officer);
    h.press(hunter, 4, QUEST_WINDOW);
    const ship = withLuck(0.3, () => npc().spawn('pirate', { map: 0, x: 30, y: 35 }))!;
    h.disband(ship);
    const captain = h.creature((npc().describeShip(ship)!['captain'] as { serial: number }).serial);
    h.aboard(hunter, captain.x + 1, captain.y);
    captain.slay(h.being(hunter));
    s.clock.advance(100);
    s.world.relocate(hunter, { x: 4, y: 35, z: 0 });
    s.clock.advance(2100);
    // The quest counts as done; the certificate is laid on the ground before the officer is asked.
    const certificate = h.carried(hunter).find((one) => one.kind === 'death certificate')!;
    certificate.place({ map: 0, x: 4, y: 36, z: 0 });
    s.scripts.usedBeing(hunter, officer);
    const goldBefore = h.being(hunter).gold;
    h.press(hunter, 8, QUEST_WINDOW);
    assert.equal(h.being(hunter).gold, goldBefore, 'no bounty without the certificate');
    assert.equal(certificate.exists, true);
    // The officer says "not yet", and the hunt goes on: taken up again, the certificate pays.
    const quests = s.world.services.get('ml-quests') as unknown as {
      holds(who: Being, key: string): boolean;
    };
    assert.equal(quests.holds(h.being(hunter), 'professional bounty'), true, 'the quest is kept');
    assert.ok(npc().status(), 'and the hunt with it');
    certificate.putIn(h.being(hunter).pack!);
    s.clock.advance(2100);
    s.scripts.usedBeing(hunter, officer);
    h.press(hunter, 8, QUEST_WINDOW);
    assert.ok(h.being(hunter).gold > goldBefore, 'paid once the certificate is at hand');
  });

  test("the bounty board lists the pirates; the Sea Market's people speak of them; eight plans make an Orc ship", async () => {
    const h = await hunt();
    const { s, npc, hunter } = h;
    withLuck(0, () => npc().spawn('pirate', { map: 0, x: 30, y: 35 }));
    const board = s.scripts.thing(
      s.world.items.get(h.being(hunter).give('bounty board', 1)!.serial)!,
    );
    npc().useBoard(board, h.being(hunter));
    const gump = s
      .packets(hunter, 0xb0)
      .map((p) => p.toString('latin1'))
      .at(-1)!;
    assert.match(gump, /1116689/, 'WANTED FOR PIRACY');
    assert.match(gump, /1116690/, 'a name');
    assert.match(gump, /1116696/, 'and its reward');
    // The officer near a player at the market tells where a pirate is, once a minute.
    const said = s.clilocs(hunter).length;
    s.clock.advance(6000);
    const heard = s.clilocs(hunter).slice(said);
    assert.equal(heard.filter((one) => one >= 1149856 && one <= 1149865).length, 1);
    s.clock.advance(6000);
    assert.equal(s.clilocs(hunter).slice(said).length, heard.length, 'not again so soon');
    // Eight parts of plans make the deed.
    const me = h.being(hunter);
    const parts: Thing[] = [];
    for (let part = 1; part <= 8; part++) {
      const plans = me.give('ruined ship plans', 1)!;
      plans.set('part', part);
      plans.set('joined', [part]);
      parts.push(plans);
    }
    assert.deepEqual(npc().planLines(parts[0]!), [
      { cliloc: 1116747 },
      { cliloc: 1116776, args: '1\t8' },
    ]);
    s.scripts.use(hunter, s.world.items.get(parts[0]!.serial)!);
    s.pick(hunter, s.world.items.get(parts[0]!.serial)!);
    assert.ok(s.clilocs(hunter).includes(1116786), 'not with itself');
    s.scripts.use(hunter, s.world.items.get(parts[0]!.serial)!);
    for (const other of parts.slice(1)) s.pick(hunter, s.world.items.get(other.serial)!);
    assert.ok(s.clilocs(hunter).includes(1116788), 'a deed for an Orc ship');
    assert.ok(h.carried(hunter).some((one) => one.kind === 'orc ship deed'));
  });

  test('when the server starts: an NPC ship left from before is crewed again, one whose captain was taken goes on sinking, and a captive is bound again beside the pole', async () => {
    const h = await hunt();
    const { s, officer, hunter, npc } = h;
    const ours = h.launch(hunter, { x: 44, y: 35 });
    s.world.relocate(hunter, { x: 4, y: 35, z: 0 });
    s.scripts.usedBeing(hunter, officer);
    h.press(hunter, 4, QUEST_WINDOW);
    const ship = withLuck(0.3, () => npc().spawn('pirate', { map: 0, x: 30, y: 35 }))!;
    h.disband(ship);
    const kept = withLuck(0.3, () => npc().spawn('merchant', { map: 0, x: 16 + 3, y: 12 + 40 }));
    const captain = h.creature((npc().describeShip(ship)!['captain'] as { serial: number }).serial);
    h.aboard(hunter, captain.x + 1, captain.y);
    captain.setHits(400);
    const rope = s.world.items.get(
      h.carried(hunter).find((one) => one.kind === 'binding rope')!.serial,
    )!;
    s.scripts.use(hunter, rope);
    s.pick(hunter, s.world.mobiles.get(captain.serial)!);
    s.clock.advance(2600);
    // The scripts read again: everyone is still there, and so is every ship.
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    assert.equal(npc().isNpcShip(ship), true, 'the scripts read again keep it');
    // The server starts afresh: no creature is saved.
    for (const one of [...s.world.mobiles.values()])
      if (one.npc) s.scripts.engine.remove(s.scripts.being(one));
    await s.scripts.load(null);
    // The pirate's ship, its captain taken, goes on sinking; the merchant is crewed again and sails on.
    assert.equal(npc().isNpcShip(ship), true);
    assert.ok(npc().describeShip(ship)!['sinksAt'], 'still sinking');
    if (kept !== undefined) {
      assert.equal(s.world.houses.has(kept), true);
      assert.ok(npc().describeShip(kept)!['captain'], 'crewed again');
    }
    const hunts = npc().status().hunts;
    assert.equal(hunts.length, 1);
    const again = (hunts[0]!.captive as { serial: number }).serial;
    const bound = h.creature(again);
    assert.equal(bound.kind, 'piratecaptain');
    assert.equal(bound.data['captive'], true);
    assert.equal(h.boats().shipOf(bound), ours.serial, 'bound again on our galleon');
  });

  test('the API: the ships, bounties and hunts on GET /api/world, and POST /api/world/npc-ships', async () => {
    const h = await hunt();
    const { s } = h;
    const api = buildApi({
      ctx: {
        world: s.world,
        scripts: s.scripts,
        npcs: s.npcs,
        combat: s.combat,
        accounts: { all: () => [], get: () => undefined },
        sessions: new Map(),
      } as never,
      store: undefined as never,
      settings: undefined as never,
      metrics: undefined as never,
      audit: undefined as never,
      access: undefined as never,
      webhooks: undefined as never,
      startedAt: Date.now(),
      endSessionsOf: () => undefined,
      shutdown: undefined,
    });
    const act = async (body: object): Promise<string> => {
      const said = await api.actions['/api/world/npc-ships']!.run(body as never, 'boss');
      return typeof said === 'string' ? said : (said as { message: string }).message;
    };
    assert.match(
      await act({ action: 'spawn', sort: 'pirate', map: 0, x: 30, y: 35 }),
      /pirate's ship/,
    );
    const world = (await api.reads['/api/world']!('boss' as never, new URLSearchParams())) as {
      npcShips: { ships: { serial: number; sort: string }[]; bounties: unknown[] };
      ships: { serial: number; npc: string | null }[];
    };
    assert.equal(world.npcShips.ships.length, 1);
    assert.equal(world.npcShips.bounties.length, 1);
    const serial = world.npcShips.ships[0]!.serial;
    assert.equal(world.ships.find((one) => one.serial === serial)?.npc, 'pirate');
    assert.match(await act({ action: 'sink', serial }), /sunk/);
    await assert.rejects(act({ action: 'fly' }), /spawn, sink/);
  });
});
