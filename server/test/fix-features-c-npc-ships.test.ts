import assert from 'node:assert/strict';
import { test } from 'node:test';
import { system, type Being, type Creature, type Thing } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { TileMatrix } from '../src/world/tile-matrix.ts';
import { BOAT_TYPES, type BoatType } from '../scripts/game/world/_ships.ts';
import { scene, withLuck } from './support/scene.ts';
import { FLOOR, GRASS, SIZE, WATER, testTerrain } from './support/terrain.ts';

/**
 * An NPC ship whose captain is off its deck waits for him rather than sinking; a captain killed leaves his
 * ship sinking for good, through a restart too. (The harbour is the NPC ships' test's own, laid out the same.)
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

test('its captain off the deck, a ship waits for him, stopped and not sinking; killed there, it sinks for good, a restart too', async () => {
  const h = await harbour();
  const { s, npc, boats } = h;
  const player = s.person(1, 'Player', 44, 60);
  const ours = h.launch(player, { x: 42, y: 35 });
  const ship = withLuck(0.9, () => npc().spawn('pirate', { map: 0, x: 28, y: 35 }))!;
  const captain = h.creature((npc().describeShip(ship)!['captain'] as { serial: number }).serial);
  // Onto the player's galleon.
  s.world.relocate(s.world.mobiles.get(captain.serial)!, { x: 42, y: 36, z: -5 });
  assert.equal(boats().shipOf(captain), ours.serial);
  s.clock.advance(5000);
  assert.equal(npc().describeShip(ship)!['sinksAt'], null, 'not sinking');
  assert.equal(boats().isMoving(ship), false, 'stopped');
  // Killed there, his ship sinks, as killed.
  captain.slay(h.being(player));
  s.clock.advance(1100);
  assert.ok(npc().describeShip(ship)!['sinksAt']);
  assert.equal(npc().describeShip(ship)!['sinking'], 'killed');
  // The server goes down and comes up: the ship is not crewed again.
  for (const mobile of [...s.npcs.npcs])
    if (h.being(mobile).data['npcShip'] === ship) s.npcs.remove(mobile);
  await s.scripts.load(null);
  s.clock.advance(100);
  assert.ok(npc().describeShip(ship)!['sinksAt'], 'still sinking');
  assert.equal(npc().describeShip(ship)!['captain'], null, 'no captain put aboard');
});

test("an orcish mage resists poison and energy 30 to 40; an archer or merchant leaves its own bow's ammunition, and a bomber none", async () => {
  const h = await harbour();
  const make = (kind: string): Creature =>
    h.s.scripts.engine.makeCreature(kind, { map: 0, x: 3, y: 35, z: 0 }, 0)!;
  const ARROW = 0x0f3f;
  const BOLT = 0x1bfb;
  /** Arrows and bolts on a corpse, by graphic: how many of each (stacked or not, as this world's item data has it). */
  const ammoOn = (corpse: Thing | undefined): Record<number, number> => {
    const counted: Record<number, number> = {};
    for (const one of corpse?.contents() ?? [])
      if (one.graphic === ARROW || one.graphic === BOLT)
        counted[one.graphic] = (counted[one.graphic] ?? 0) + one.amount;
    return counted;
  };
  const killer = h.s.person(1, 'Killer', 3, 36);
  const corpseOf = (victim: Creature): Thing | undefined => {
    const corpses = () =>
      h.s.world.items.inRange(0, 3, 35, 2).filter((item) => item.itemId === 0x2006);
    const before = new Set(corpses().map((item) => item.serial));
    victim.slay(h.being(killer));
    h.s.clock.advance(100);
    const item = corpses().find((one) => !before.has(one.serial));
    return item ? h.s.scripts.thing(item) : undefined;
  };
  for (let i = 0; i < 4; i++) {
    const mage = make('orcishcrewmage');
    assert.ok(mage.resists.poison >= 30 && mage.resists.poison <= 40, String(mage.resists.poison));
    assert.ok(mage.resists.energy >= 30 && mage.resists.energy <= 40, String(mage.resists.energy));
    mage.remove();
    const bomber = make('orcishcrewbomber');
    assert.ok(bomber.resists.poison <= 25);
    assert.deepEqual(ammoOn(corpseOf(bomber)), {}, 'a bomber leaves none');
    for (const kind of ['orcishcrewarcher', 'merchantcrew']) {
      const archer = make(kind);
      const bow = archer.worn().find((one) => one.layer === 2)!.thing.graphic;
      const crossbow = bow === 0x0f50 || bow === 0x13fd;
      // (The test's item data stacks neither, so a full corpse may take fewer than the twenty-five.)
      const ammo = ammoOn(corpseOf(archer));
      assert.deepEqual(Object.keys(ammo), [String(crossbow ? BOLT : ARROW)], kind);
      assert.ok(ammo[crossbow ? BOLT : ARROW]! > 0 && ammo[crossbow ? BOLT : ARROW]! <= 25);
    }
  }
});
