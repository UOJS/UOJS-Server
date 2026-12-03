import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { join } from 'node:path';
import { createLogger } from '../src/log.ts';
import { loadContent } from '../src/world/content.ts';
import { system, type Being, type Thing } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { TileMatrix } from '../src/world/tile-matrix.ts';
import { BOAT_TYPES } from '../scripts/game/world/_ships.ts';
import { scene } from './support/scene.ts';
import { FLOOR, GRASS, SIZE, WATER, testTerrain } from './support/terrain.ts';

/**
 * Endless Journey cannons: an empty magazine at PREP's loading step says the
 * magazine's own words, and a galleon's cannons outlast a start without the
 * boats system. The harbour is the one ej-cannons.test.ts builds.
 */

const TOKUNO = BOAT_TYPES.find((type) => type.deed === 'tokuno ship deed')!;
const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const turn = (x: number, y: number, facing: number): [number, number] => {
  let [a, b] = [x, y];
  for (let i = 0; i < facing; i++) [a, b] = [-b, a];
  return [a, b];
};
type Part = [itemId: number, x: number, y: number, z: number, flags: number];
/** What piles up: the shot, the powder charges old and new, fuse cord, saltpeter and the like, ingots and gold. */
const PILES = new Set([
  16932, 16869, 17601, 16939, 0xa2be, 0xa2bf, 0x1420, 0x1421, 0x423a, 0x1bf2, 0x0eed,
]);

function tokunoMultis(): Map<number, Part[]> {
  const multis = new Map<number, Part[]>();
  for (let stage = 0; stage < 3; stage++)
    for (let facing = 0; facing < 4; facing++) {
      const parts: Part[] = [];
      for (let x = -2; x <= 2; x++)
        for (let y = -9; y <= 9; y++) parts.push([FLOOR, ...turn(x, y, facing), 0, 1]);
      const fit = (graphic: number, x: number, y: number, z = 0): void =>
        void parts.push([graphic, ...turn(x, y, facing), z, 0]);
      fit(37579 + facing + stage * 10, 0, 0);
      fit(0x14fa, 2, -2, 7);
      fit(0x14fa, -2, -2, 7);
      fit(37650 + facing * 2 + stage * 10, 0, 7, 1);
      fit(37239 + facing * 10 + stage * 100, 0, 4);
      TOKUNO.cannons!.forEach(([x, y], i) => fit(37324 + i + facing * 10 + stage * 100, x, y));
      multis.set(0x30 + stage * 4 + facing, parts);
    }
  return multis;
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

interface CannonsApi {
  arm(ship: number, size: 'light' | 'heavy' | 'massive'): number;
  ready(cannon: number, sort?: string): boolean;
  fire(cannon: number, by?: Being): boolean;
  targets(cannon: number): { ships: number[]; beings: Being[]; things: Thing[] };
  of(ship: number): number[];
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; enabled?: boolean; run: () => void }[];
  tooltip(cannon: Thing): { cliloc: number; args?: string }[];
  describeShip(ship: number): Record<string, unknown>[];
  found(by: Being, at: { map: number; x: number; y: number }): boolean;
  status(): Record<string, unknown>;
}

async function harbour(era: 'hs' | 'ej' = 'ej', realCrafts = false) {
  const s = scene();
  if (realCrafts)
    s.world.content = {
      ...s.world.content,
      crafts: loadContent(join(import.meta.dirname, '..', 'content'), createLogger('silent'))
        .crafts,
    };
  s.world.tileData = testTerrain().data;
  s.world.map(0).tiles = sea();
  // The supplies pile up, as the client's data has them (the test's data stops short of their looks).
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    PILES.has(graphic) ? { layer: 0, container: false, stackable: true } : traits(graphic);
  const { index, data } = mulFiles(tokunoMultis());
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  const cannons = () => s.world.services.get('cannons') as unknown as CannonsApi;
  const boats = () =>
    s.world.services.get('boats') as unknown as {
      describe(ship: number): Record<string, unknown>;
      staff(serial: number, action: Record<string, unknown>): string | { error: string };
      menu(viewer: Being, target: Being): { cliloc: number; run: () => void }[];
    };
  const press = (m: Mobile, button: number): void => {
    const [serial, open] = [...m.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, 'no window is open');
    s.answer(m, serial, open.typeId, button);
  };
  const launch = (m: Mobile, at: { x: number; y: number }) => {
    const made = being(m).give('tokuno ship deed', 1)!;
    s.scripts.use(m, s.world.items.get(made.serial)!);
    press(m, 2);
    s.pick(m, at);
    return [...s.world.houses.values()].at(-1)!;
  };
  const aboard = (m: Mobile, x: number, y: number) => s.world.relocate(m, { x, y, z: -5 });
  const cannonItems = (ship: number) =>
    cannons()
      .of(ship)
      .map((serial) => s.world.items.get(serial)!);
  const stateOf = (item: ItemRecord) =>
    s.world.items.get(item.serial)?.data?.props?.['cannon'] as Record<string, unknown>;
  const deploy = (m: Mobile, spot: { x: number; y: number }, deed = 'culverin deed') => {
    const made = being(m).give(deed, 1)!;
    s.scripts.use(m, s.world.items.get(made.serial)!);
    s.pick(m, spot);
    return made;
  };
  /** Lifts a pile from the pack and drops it onto something. */
  const dropOn = (m: Mobile, pile: Thing, onto: ItemRecord): void => {
    lift(s.world, m, pile.serial, pile.amount);
    drop(s.world, m, pile.serial, 0xffff, 0xffff, 0, onto.serial);
  };
  const magazine = (cannon: ItemRecord) =>
    [...s.world.items.childrenOf(cannon.serial)].map((one) => ({
      kind: one.data?.kind,
      amount: one.amount,
    }));
  return {
    s,
    being,
    thing,
    cannons,
    boats,
    press,
    launch,
    aboard,
    cannonItems,
    stateOf,
    deploy,
    dropOn,
    magazine,
  };
}

/** Ours at (18, 30) and theirs at (26, 30), four tiles off our starboard side; our captain by the starboard pad ahead of the mast. */
async function engagement(era: 'hs' | 'ej' = 'ej') {
  const h = await harbour(era);
  const captain = h.s.person(1, 'Captain', 18, 60, { [skill('Mining')]: 100 });
  const ours = h.launch(captain, { x: 18, y: 30 });
  const rival = h.s.person(2, 'Rival', 26, 60);
  const theirs = h.launch(rival, { x: 26, y: 30 });
  h.aboard(captain, 19, 27);
  return { ...h, captain, ours, rival, theirs };
}

describe('Endless Journey cannons: fixes', () => {
  test('PREP with no shot in the magazine says the magazine has no ammo, and logs "Need ammo."', async () => {
    const h = await engagement();
    const { s, captain, ours, deploy, cannonItems, stateOf, being, press, dropOn } = h;
    deploy(captain, { x: 20, y: 27 });
    const [cannon] = cannonItems(ours.serial);
    assert.ok(cannon);
    const me = being(captain);
    me.give('ramrod', 1);
    // Powder and fuse, but no shot.
    dropOn(captain, me.give('powder charge', 2)!, cannon);
    dropOn(captain, me.give('fuse cord', 2)!, cannon);
    s.scripts.use(captain, cannon);
    press(captain, 1);
    s.clock.advance(4100);
    assert.equal(stateOf(cannon)['prepared'], true);
    s.clock.advance(1600);
    assert.equal(stateOf(cannon)['charged'], true);
    s.clock.advance(1600);
    assert.equal(stateOf(cannon)['ammo'], undefined, 'nothing loaded');
    const said = s.clilocs(captain);
    assert.equal(said.at(-1), 1158932, 'The magazine does not have ammo to load this cannon with.');
    assert.ok(!said.slice(-1).includes(1158933));
  });

  test("a galleon's cannons outlast a start without the boats system, and are let go with a ship the boats system does not know", async () => {
    const h = await engagement();
    const { s, captain, ours, deploy, cannonItems } = h;
    deploy(captain, { x: 20, y: 27 });
    const [cannon] = cannonItems(ours.serial);
    assert.ok(cannon);
    const again = s.restart();
    again.world.tileData = s.world.tileData;
    again.world.map(0).tiles = s.world.map(0).tiles;
    again.world.multis = s.world.multis;
    again.scripts.attach({ houses: new HouseSystem(again.world, again.loop) });
    // The boats system, as one turned off or failing to start: nothing is offered as "boats".
    again.scripts.builtin(system('boats', () => undefined));
    await again.scripts.load(null);
    assert.equal(again.world.services.get('boats'), undefined, 'no boats service');
    assert.ok(again.world.items.get(cannon.serial), 'the cannon is still there');
    const cannons = again.world.services.get('cannons') as unknown as {
      of(ship: number): number[];
    };
    assert.deepEqual(cannons.of(ours.serial), [cannon.serial], 'and still the ship’s');
  });
});
