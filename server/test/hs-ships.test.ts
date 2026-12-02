import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { describe, test } from 'node:test';
import { PacketReader, PacketWriter, clientVersion } from '@uojs/protocol';
import { buildApi } from '../src/admin/admin-api.ts';
import { buildHandlers } from '../src/network/handlers/index.ts';
import { incomingPacketLength } from '../src/network/packet-lengths.ts';
import type { Being, Thing } from '../src/scripting/index.ts';
import { checkClientFolder } from '../src/world/client-folder.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { loadMultis } from '../src/world/map-loader.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { announceArrival, announceDeparture } from '../src/world/presence.ts';
import { TileMatrix } from '../src/world/tile-matrix.ts';
import { uopHash } from '../src/world/uop.ts';
import {
  accessOf,
  damageLevel,
  NEW_ACCESS,
  paintedHue,
  permanentRepair,
  roleOf,
  sailingSpeed,
  BOAT_TYPES,
} from '../scripts/game/world/_ships.ts';
import { COLLECTION } from '../scripts/game/features/collections/_data.ts';
import { scene, withLuck } from './support/scene.ts';
import { FLOOR, GRASS, SIZE, TEST_MAPS, WATER, testTerrain } from './support/terrain.ts';

/**
 * High Seas' ships (part 2): the galleons and the rowboat on the water from
 * their deeds, their fittings, pilots and runes; piloting, the mouse's
 * steering and the smooth movement packet for clients that know it;
 * durability, repairs, paint and security; dry docking and the Sea Market's
 * dockmaster; and the client's multis read from MultiCollection.uop.
 *
 * On a sea of the test's own: water at -5 everywhere but a strip of grass at
 * the west edge, with galleon and rowboat multis laid out as the client's are
 * (their fittings where the real ones lie, facing north and turned).
 */

const handlers = buildHandlers();
const TOKUNO_INDEX = BOAT_TYPES.findIndex((type) => type.deed === 'tokuno ship deed');
/** The Tokuno galleon's holds, each way it faces, pristine, then damaged twice: the client's graphics. */
const TOKUNO_HOLDS = [
  [37239, 37374, 36969, 37104],
  [37971, 38106, 37701, 37836],
  [38569, 38434, 38709, 38849],
];
const turn = (x: number, y: number, facing: number): [number, number] => {
  let [a, b] = [x, y];
  for (let i = 0; i < facing; i++) [a, b] = [-b, a];
  return [a, b];
};

type Part = [itemId: number, x: number, y: number, z: number, flags: number];

/** A Tokuno galleon's twelve multis and a rowboat's four, as multi.idx and multi.mul hold them. */
function shipMultis(): Map<number, Part[]> {
  const multis = new Map<number, Part[]>();
  for (let stage = 0; stage < 3; stage++)
    for (let facing = 0; facing < 4; facing++) {
      const parts: Part[] = [];
      for (let x = -2; x <= 2; x++)
        for (let y = -9; y <= 9; y++) parts.push([FLOOR, ...turn(x, y, facing), 0, 1]);
      const fit = (graphic: number, x: number, y: number, z = 0): void =>
        void parts.push([graphic, ...turn(x, y, facing), z, 0]);
      fit(37579 + facing + stage * 10, 0, 0); // the mast
      for (const [x, y] of [
        [2, -2],
        [-2, -2],
        [2, 3],
        [-2, 3],
      ] as const)
        fit(0x14fa, x, y, 7); // the ropes
      fit(37650 + facing * 2 + stage * 10, 0, 7, 1); // the wheel
      fit(TOKUNO_HOLDS[stage]![facing]!, 0, 4); // the hold
      [
        [1, 4],
        [-1, 4],
        [0, 5],
        [1, 5],
        [-1, 5],
      ].forEach(([x, y], i) => fit(37240 + i + facing * 10 + stage * 100, x!, y!));
      [
        [0, -9],
        [-2, -3],
        [2, -3],
        [-2, 2],
        [2, 2],
      ].forEach(([x, y], i) => fit(37324 + i + facing * 10 + stage * 100, x!, y!));
      multis.set(0x30 + stage * 4 + facing, parts);
    }
  for (let facing = 0; facing < 4; facing++) {
    const parts: Part[] = [];
    for (let x = -1; x <= 1; x++)
      for (let y = -3; y <= 3; y++) parts.push([FLOOR, ...turn(x, y, facing), 0, 1]);
    parts.push([0x14f8, ...turn(0, -2, facing), 5, 0]);
    parts.push([0x3ebd + facing * 2, ...turn(1, 3, facing), 0, 0]);
    parts.push([0x3ebc + facing * 2, ...turn(0, 4, facing), 0, 0]);
    multis.set(0x3c + facing, parts);
  }
  // A boat of before: a small ship, five tiles across and eleven long, each way.
  for (let facing = 0; facing < 4; facing++) {
    const parts: Part[] = [];
    for (let x = -2; x <= 2; x++)
      for (let y = -5; y <= 5; y++) parts.push([FLOOR, ...turn(x, y, facing), 0, 1]);
    multis.set(facing, parts);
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

/**
 * The same multis as a MultiCollection.uop: an entry for each, deflated or
 * not, each piece with a flag word (0 or 256 for the structure, 1 or 257 for
 * a fitting) and some of the client's words after it.
 */
function uopFile(multis: Map<number, Part[]>): Buffer {
  const bodies = [...multis].map(([id, parts], n) => {
    const pieces = parts.map(([itemId, x, y, z, flags], i) => {
      const words = i % 3 === 0 ? 2 : 0;
      const piece = Buffer.alloc(14 + words * 4);
      piece.writeUInt16LE(itemId, 0);
      piece.writeInt16LE(x, 2);
      piece.writeInt16LE(y, 4);
      piece.writeInt16LE(z, 6);
      piece.writeUInt16LE((flags === 0 ? 1 : 0) | (i % 2 === 0 ? 256 : 0), 8);
      piece.writeUInt32LE(words, 10);
      return piece;
    });
    const head = Buffer.alloc(8);
    head.writeInt32LE(id, 0);
    head.writeInt32LE(parts.length, 4);
    const raw = Buffer.concat([head, ...pieces]);
    const packed = n % 2 === 0;
    return { id, raw, stored: packed ? deflateSync(raw) : raw, packed };
  });
  const header = Buffer.alloc(28);
  header.writeUInt32LE(0x0050594d, 0);
  header.writeBigInt64LE(28n, 12);
  const table = Buffer.alloc(12 + bodies.length * 34);
  table.writeUInt32LE(bodies.length, 0);
  let at = 28 + table.length;
  bodies.forEach((body, i) => {
    const e = 12 + i * 34;
    table.writeBigInt64LE(BigInt(at), e);
    table.writeUInt32LE(0, e + 8);
    table.writeUInt32LE(body.stored.length, e + 12);
    table.writeUInt32LE(body.raw.length, e + 16);
    table.writeBigUInt64LE(
      uopHash(`build/multicollection/${String(body.id).padStart(6, '0')}.bin`),
      e + 20,
    );
    table.writeUInt16LE(body.packed ? 1 : 0, e + 32);
    at += body.stored.length;
  });
  return Buffer.concat([header, table, ...bodies.map((body) => body.stored)]);
}

/** A sea: water at -5 everywhere, but grass at the west edge (x 0 to 6). */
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

async function harbour(era: 'hs' | 'sa' | 'ml' = 'hs', options: { wide?: boolean } = {}) {
  const s = scene();
  s.world.tileData = testTerrain().data;
  // The test's sea; or, wide, the whole of Felucca's size, without terrain (the Sea Market's waters).
  if (options.wide)
    s.world.maps.set(0, { ...s.world.map(0), width: 7168, height: 4096, tiles: undefined });
  else s.world.map(0).tiles = sea();
  const { index, data } = mulFiles(shipMultis());
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const boats = () =>
    s.world.services.get('boats') as unknown as {
      steer(who: Being, direction: number, speed: number): void;
      damage(ship: number, amount: number): void;
      menu(viewer: Being, target: Being): { cliloc: number; run: () => void }[];
      thingMenu(viewer: Being, thing: Thing): { cliloc: number; run: () => void }[];
      describe(ship: number): Record<string, unknown>;
      staff(serial: number, action: Record<string, unknown>): string | { error: string };
      setHits(ship: number, hits: number): void;
    };
  const press = (m: Mobile, button: number): void => {
    const [serial, open] = [...m.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, 'no window is open');
    s.answer(m, serial, open.typeId, button);
  };
  const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  const store = (ship: number) =>
    s.world.scriptData.get('boats')?.get(`boat:${ship}`) as Record<string, unknown>;
  const parts = (ship: number) =>
    (s.world.houses.get(ship)?.fittings ?? []).map((serial) => s.world.items.get(serial)!);
  const role = (ship: number, name: string) =>
    parts(ship).filter((item) => item.data?.props?.['shipPart'] === name);
  /** Puts a galleon on the water, facing as said (the window's buttons: 1 west, 2 north, 3 south, 4 east). */
  const launch = (m: Mobile, deed: string, at: { x: number; y: number }, button = 2) => {
    const made = being(m).give(deed, 1)!;
    s.scripts.use(m, s.world.items.get(made.serial)!);
    press(m, button);
    s.pick(m, at);
    return [...s.world.houses.values()].at(-1)!;
  };
  const aboard = (m: Mobile, x: number, y: number) => s.world.relocate(m, { x, y, z: -5 });
  /** What a mobile was told of since a mark, by packet number. */
  const sent = (m: Mobile, id: number) => s.packets(m, id);
  return { s, being, boats, press, settle, store, parts, role, launch, aboard, sent };
}

describe('High Seas ships: the multis', () => {
  test('MultiCollection.uop is read as multi.mul is, and wins where a folder has both', async () => {
    const multis = shipMultis();
    const fromMul = (() => {
      const { index, data } = mulFiles(multis);
      return MultiData.parse(index, data);
    })();
    const fromUop = MultiData.parseUop(uopFile(multis));
    for (const id of [0x30, 0x31, 0x3a, 0x3c, 0x3f]) {
      const a = fromMul.get(id)!;
      const b = fromUop.get(id)!;
      assert.deepEqual(b.structure, a.structure, `the structure of ${id}`);
      assert.deepEqual(b.fittings, a.fittings, `the fittings of ${id}`);
    }
    assert.equal(fromUop.get(0x50), undefined);
    // A folder with an old multi.mul (no galleons) beside a MultiCollection.uop that has them: the uop is read.
    const dir = await mkdtemp(join(tmpdir(), 'uojs-hs-multis-'));
    const old = mulFiles(new Map([[0, multis.get(0)!]]));
    await writeFile(join(dir, 'multi.idx'), old.index);
    await writeFile(join(dir, 'multi.mul'), old.data);
    await writeFile(join(dir, 'MultiCollection.uop'), uopFile(multis));
    const files = ['multi.idx', 'multi.mul', 'MultiCollection.uop'];
    assert.ok(loadMultis(dir, files)?.get(0x30), 'the galleon, from the uop');
    assert.equal(loadMultis(dir, ['multi.idx', 'multi.mul'])?.get(0x30), undefined);
  });

  test("a High Seas world's client folder must have the galleons' multis", async () => {
    const dir = await mkdtemp(join(tmpdir(), 'uojs-hs-folder-'));
    await writeFile(join(dir, 'tiledata.mul'), Buffer.alloc(0));
    const old = mulFiles(new Map([[0, shipMultis().get(0)!]]));
    await writeFile(join(dir, 'multi.idx'), old.index);
    await writeFile(join(dir, 'multi.mul'), old.data);
    const said = (era: 'sa' | 'hs') =>
      checkClientFolder(dir, TEST_MAPS, era).problems.filter((p) => p.includes('High Seas'));
    assert.deepEqual(said('sa'), [], 'nothing asked before High Seas');
    assert.equal(said('hs').length, 1, 'too old for High Seas');
    const full = new Map([...shipMultis()]);
    for (const id of [0x18, 0x24, 0x40]) full.set(id, full.get(0x30)!);
    await writeFile(join(dir, 'MultiCollection.uop'), uopFile(full));
    assert.deepEqual(said('hs'), [], 'a High Seas client has them');
  });
});

describe('High Seas ships: the reckonings', () => {
  test('damage levels, speeds, repairs, paint and access', () => {
    assert.deepEqual(
      [100000, 80000, 60000, 30000, 10000].map((hits) => damageLevel(hits, 100000)),
      [0, 1, 2, 3, 4],
    );
    assert.deepEqual(
      sailingSpeed({ fast: true, drift: false }, { sort: 'galleon', level: 0, propped: false }),
      {
        seconds: 0.25,
        client: 4,
      },
    );
    assert.deepEqual(
      sailingSpeed({ fast: true, drift: false }, { sort: 'galleon', level: 2, propped: false }),
      {
        seconds: 1,
        client: 2,
      },
    );
    assert.deepEqual(
      sailingSpeed({ fast: true, drift: true }, { sort: 'rowboat', level: 0, propped: false }),
      {
        seconds: 1,
        client: 2,
      },
    );
    // Half the damage mended by lumber enough for half and cloth enough for all: half, and only so much of each.
    const plan = permanentRepair(50, { carpentry: 0, tailoring: 100 }, { wood: 425, cloth: 10000 });
    assert.ok('share' in plan);
    assert.equal(plan.share, 0.5);
    assert.deepEqual([plan.wood, plan.cloth], [425, 213]);
    assert.deepEqual(permanentRepair(50, { carpentry: 0, tailoring: 0 }, { wood: 10, cloth: 10 }), {
      wanted: { wood: 85, cloth: 85 },
    });
    // Coats darken a paint, and two paints the other way.
    assert.equal(paintedHue({ base: 1720 }), 1720);
    assert.equal(paintedHue({ base: 1720, paint: 276, coats: 2 }), 274);
    assert.equal(paintedHue({ base: 1720, paint: 1900, coats: 2 }), 1902);
    // A denial by name stands against the rest; another character of a trusted account is a passenger.
    const access = {
      ...NEW_ACCESS(),
      public: 'crew' as const,
      list: { '7': 'denied' as const, '8': 'officer' as const },
    };
    const someone = {
      staff: false,
      owner: false,
      inParty: false,
      ownerLeads: false,
      inGuild: false,
      others: [],
    };
    assert.equal(accessOf(access, { ...someone, serial: 7 }), 'denied');
    assert.equal(accessOf(access, { ...someone, serial: 9 }), 'crew');
    assert.equal(
      accessOf(
        { ...NEW_ACCESS(), list: { '8': 'officer' } },
        { ...someone, serial: 9, others: [8] },
      ),
      'passenger',
    );
    assert.equal(
      accessOf(
        { ...NEW_ACCESS(), party: 'officer', partyCounts: 'leader' },
        { ...someone, serial: 9, inParty: true },
      ),
      'none',
      'the party counts only while the captain leads it',
    );
    // A galleon's fittings, known by where they lie facing north, wherever it faces.
    const tokuno = BOAT_TYPES[TOKUNO_INDEX]!;
    assert.equal(
      roleOf(tokuno, { graphic: 1, x: -4, y: 0 }, 1),
      'hold',
      'the hold of one facing east',
    );
    assert.equal(roleOf(tokuno, { graphic: 1, x: 0, y: 7 }, 0), 'wheel');
    assert.equal(roleOf(tokuno, { graphic: 0x14fa, x: 9, y: 9 }, 2), 'line');
    assert.equal(roleOf(tokuno, { graphic: 1, x: 3, y: -2 }, 1), 'cannon pad');
  });
});

describe('High Seas ships: galleons', () => {
  test('a deed asks which way, then puts the galleon out with its fittings, pilot, runes and colour; one ship at a time', async () => {
    const { s, launch, store, role, being } = await harbour();
    const captain = s.person(1, 'Captain', 30, 60);
    const ship = launch(captain, 'tokuno ship deed', { x: 30, y: 30 }, 4);
    assert.ok(ship, 'on the water');
    assert.equal(ship.multiId, 0x31, 'facing east, as chosen');
    const data = store(ship.serial);
    assert.equal(data['facing'], 1);
    const hold = role(ship.serial, 'hold');
    assert.equal(hold.length, 1);
    assert.equal(hold[0]!.itemId, 37374, "the hold in the east-facing multi's look");
    assert.equal(role(ship.serial, 'line').length, 4);
    assert.equal(role(ship.serial, 'wheel').length, 1);
    assert.equal(role(ship.serial, 'cannon pad').length, 5);
    assert.equal(role(ship.serial, 'hold piece').length, 5);
    // The pilot stands a tile astern of the middle (east-facing: to the west), on the deck.
    const pilot = s.world.mobilesInRange(0, 30, 30, 10).find((m) => m.npc);
    assert.ok(pilot, 'a pilot');
    assert.deepEqual([pilot.x, pilot.y, pilot.z], [31, 30, -5], 'on the deck');
    const named = (
      s.scripts.engine as unknown as { nameParts(who: Being): { after?: string } }
    ).nameParts(s.scripts.being(pilot));
    assert.equal(named.after, 'the Pilot of an unnamed ship');
    // Two runes, to the pack and the bank; a colour of its own.
    const runes = [...s.world.items.all()].filter(
      (item) => item.data?.props?.['shipRune'] !== undefined,
    );
    assert.equal(runes.length, 2);
    assert.ok(s.clilocs(captain).includes(1149580), 'one in the pack');
    assert.ok(s.clilocs(captain).includes(1149581), 'one in the bank');
    const paint = data['paint'] as { base: number };
    assert.ok(paint.base >= 1701 && paint.base <= 1908);
    assert.equal(hold[0]!.hue, paint.base, 'its fittings painted alike');
    // A second ship is refused; a rowboat is not.
    being(captain).give('gargoyle ship deed', 1);
    const second = [...s.world.items.all()].find(
      (item) => item.data?.kind === 'gargoyle ship deed',
    )!;
    s.scripts.use(captain, second);
    assert.equal(s.clilocs(captain).at(-1), 1116758, 'You already have a ship deployed!');
  });

  test('piloting: the wheel makes the ship its pilot’s mount; the mouse steers it, one tile gliding for a High Seas client', async () => {
    const { s, launch, role, being, boats, aboard, sent } = await harbour();
    const captain = s.person(1, 'Captain', 30, 60);
    const ship = launch(captain, 'tokuno ship deed', { x: 30, y: 30 });
    captain.client = { ...captain.client!, version: clientVersion(7, 0, 9, 0) };
    const old = s.person(2, 'Old', 30, 50);
    aboard(captain, 30, 36);
    s.scripts.use(captain, role(ship.serial, 'wheel')[0]!);
    assert.equal(s.clilocs(captain).at(-1), 1116727, 'You are now piloting this vessel.');
    const mount = s.world.items.equippedOn(captain.serial, 25);
    assert.equal(mount?.itemId, 0x3e96, 'the ship is their mount');
    // 0xBF 0x33: north, fast.
    const before = sent(captain, 0xf6).length;
    const oldBefore = sent(old, 0xf3).length + sent(old, 0x1a).length;
    const w = new PacketWriter(0xbf).u16(0x33).u32(captain.serial).u8(0).u8(0).u8(2);
    const packet = w.finish();
    void handlers
      .get(0xbf)!
      .handle(
        { mobile: captain, ctx: { world: s.world, scripts: s.scripts } } as never,
        new PacketReader(packet, incomingPacketLength(0xbf, undefined) === 0 ? 3 : 1),
      );
    assert.deepEqual([ship.x, ship.y], [30, 29], 'a step north at once');
    const glide = sent(captain, 0xf6).slice(before);
    assert.equal(glide.length, 1, 'one 0xF6 for the step');
    const r = new PacketReader(glide[0]!, 3);
    assert.deepEqual(
      [r.u32(), r.u8(), r.u8(), r.u8(), r.u16(), r.u16()],
      [ship.serial, 4, 0, 0, 30, 29],
    );
    r.u16();
    const count = r.u16();
    const entries = Array.from({ length: count }, () => ({
      serial: r.u32(),
      x: r.u16(),
      y: r.u16(),
      z: r.u16(),
    }));
    assert.ok(
      entries.some((one) => one.serial === captain.serial && one.y === 35),
      'the pilot, carried',
    );
    assert.equal(sent(captain, 0x20).length, 0, "no teleport's update for one whose client glides");
    // The client from before High Seas sees the ship afresh, as before.
    assert.ok(
      sent(old, 0xf3).length + sent(old, 0x1a).length > oldBefore,
      'an older client is sent the ship',
    );
    assert.equal(sent(old, 0xf6).length, 0, 'and never 0xF6');
    s.clock.advance(300);
    assert.equal(ship.y, 28, 'and on at full speed');
    boats().steer(being(captain), 0, 0);
    const y = ship.y;
    s.clock.advance(1000);
    assert.equal(ship.y, y, 'speed 0 stops it');
    // Using the wheel again lets go.
    s.scripts.use(captain, role(ship.serial, 'wheel')[0]!);
    assert.equal(s.clilocs(captain).at(-1), 1149592, 'You are no longer piloting this vessel.');
    assert.equal(s.world.items.equippedOn(captain.serial, 25), undefined);
  });

  test('a turn lays the fittings out as the new multi has them; damage shows on a galleon, slows it and scuttles it', async () => {
    const { s, launch, role, boats, aboard, store } = await harbour();
    const captain = s.person(1, 'Captain', 30, 60);
    const ship = launch(captain, 'tokuno ship deed', { x: 30, y: 30 });
    aboard(captain, 30, 33);
    s.scripts.heard(captain, 'turn right');
    s.clock.advance(600);
    assert.equal(ship.multiId, 0x31);
    const hold = role(ship.serial, 'hold')[0]!;
    assert.equal(hold.itemId, 37374, 'the hold in its east-facing look');
    assert.deepEqual(hold.place.kind === 'world' ? [hold.place.x, hold.place.y] : [], [26, 30]);
    // Moderately damaged: its second stage, with its fittings to match.
    boats().damage(ship.serial, 50000);
    assert.equal(ship.multiId, 0x35);
    assert.equal(role(ship.serial, 'hold')[0]!.itemId, 38106);
    assert.equal(store(ship.serial)['hits'], 50000);
    // Scuttled: no sailing, and it says so.
    boats().damage(ship.serial, 30000);
    assert.equal(ship.multiId, 0x39, 'severely damaged');
    s.scripts.heard(captain, 'forward');
    assert.ok(s.clilocs(captain).includes(1116687), 'Arr, we be scuttled!');
    // Emergency repairs hold it together for six minutes.
    const pack = s.world.items.equippedOn(captain.serial, 21)!;
    s.world.items.create(0x1bd7, { kind: 'container', parent: pack.serial, x: 1, y: 1 }, 30); // boards
    s.world.items.create(0x1766, { kind: 'container', parent: pack.serial, x: 1, y: 1 }, 60); // cloth
    const pilot = s.world.mobilesInRange(0, 30, 30, 10).find((m) => m.npc)!;
    const entry = boats()
      .menu(s.scripts.being(captain), s.scripts.being(pilot))
      .find((one) => one.cliloc === 1116589)!;
    entry.run();
    assert.equal(s.clilocs(captain).at(-1), 1116592, 'repairs holding');
    const x = ship.x;
    s.scripts.heard(captain, 'forward one');
    assert.equal(ship.x, x + 1, 'it sails, held together (facing east)');
  });

  test('nothing scuttles a ship on Trammel', async () => {
    const { s, boats, launch } = await harbour();
    s.world.maps.set(1, { ...s.world.map(0), id: 1, name: 'Trammel' });
    const captain = s.person(1, 'Captain', 30, 60);
    const ship = launch(captain, 'tokuno ship deed', { x: 30, y: 30 });
    ship.map = 1;
    boats().damage(ship.serial, 99999);
    assert.equal(boats().describe(ship.serial)['hits'], 25000);
  });

  test('permanent repairs near land, with lumber and cloth from the pack', async () => {
    const { s, launch, boats, aboard } = await harbour();
    const captain = s.person(1, 'Captain', 18, 60, { 11: 100 }); // Carpentry
    const ship = launch(captain, 'tokuno ship deed', { x: 18, y: 30 });
    aboard(captain, 18, 33);
    boats().setHits(ship.serial, 90000);
    const pack = s.world.items.equippedOn(captain.serial, 21)!;
    s.world.items.create(0x1bd7, { kind: 'container', parent: pack.serial, x: 1, y: 1 }, 200);
    s.world.items.create(0x1766, { kind: 'container', parent: pack.serial, x: 1, y: 1 }, 200);
    const pilot = s.world.mobilesInRange(0, 18, 30, 10).find((m) => m.npc)!;
    boats()
      .menu(s.scripts.being(captain), s.scripts.being(pilot))
      .find((one) => one.cliloc === 1116590)!
      .run();
    assert.equal(s.clilocs(captain).at(-1), 1116598, 'repaired');
    assert.equal(boats().describe(ship.serial)['hits'], 100000, 'whole again');
  });

  test("security: only the crew command it, a denied player cannot board, the hold is the officers'", async () => {
    const { s, launch, role, aboard, being, store } = await harbour();
    const captain = s.person(1, 'Captain', 30, 60);
    const ship = launch(captain, 'tokuno ship deed', { x: 30, y: 30 });
    const stranger = s.person(2, 'Stranger', 30, 42);
    const line = role(ship.serial, 'line')[0]!;
    const lineAt = line.place.kind === 'world' ? line.place : { x: 0, y: 0, z: 0 };
    s.world.relocate(stranger, { x: lineAt.x + (lineAt.x > 30 ? 2 : -2), y: lineAt.y, z: -5 });
    s.scripts.use(stranger, line);
    assert.equal(
      s.clilocs(stranger).at(-1),
      1116617,
      'You do not have permission to board this ship.',
    );
    // The captain lets anyone aboard as a passenger, but for a foe denied by name.
    const foe = s.person(3, 'Foe', 10, 2);
    s.world.relocate(foe, stranger);
    const data = store(ship.serial);
    s.world.scriptData.get('boats')!.set(`boat:${ship.serial}`, {
      ...data,
      access: {
        ...(data['access'] as object),
        public: 'passenger',
        list: { [String(foe.serial)]: 'denied' },
      },
    });
    s.scripts.use(foe, line);
    assert.equal(s.clilocs(foe).at(-1), 1116617, 'the foe is kept off');
    assert.equal(being(foe).house, undefined);
    s.scripts.use(stranger, line);
    assert.deepEqual([stranger.x, stranger.y], [lineAt.x, lineAt.y], 'aboard by the rope');
    aboard(stranger, 30, 34);
    const x = ship.x;
    s.scripts.heard(stranger, 'forward one');
    assert.equal(ship.y, 30, 'a passenger is not obeyed');
    assert.equal(ship.x, x);
    aboard(stranger, 30, 33);
    s.scripts.use(stranger, role(ship.serial, 'hold')[0]!);
    assert.equal(s.clilocs(stranger).at(-1), 1010436, 'the hold is not for passengers');
  });

  test('ship runes lead to the deck wherever the ship sails, not to one it bars; harbor masters make more', async () => {
    const { s, launch, aboard, being, store } = await harbour();
    const captain = s.person(1, 'Captain', 30, 60, { 25: 100 }); // Magery
    const ship = launch(captain, 'tokuno ship deed', { x: 30, y: 30 });
    aboard(captain, 30, 33);
    s.scripts.heard(captain, 'forward one');
    s.world.relocate(captain, { x: 10, y: 60, z: 0 });
    const rune = [...s.world.items.all()].find(
      (item) => item.data?.props?.['shipRune'] !== undefined && item.place.kind === 'container',
    )!;
    const boats = s.world.services.get('boats') as unknown as {
      travelMark(thing: Thing, who: Being): unknown;
    };
    assert.deepEqual(boats.travelMark(s.scripts.thing(rune), being(captain)), {
      map: 0,
      x: 30,
      y: 26,
      z: -5,
    });
    const stranger = s.person(2, 'Stranger', 10, 62);
    assert.equal(boats.travelMark(s.scripts.thing(rune), being(stranger)), 1116617);
    assert.ok(store(ship.serial)['id'], 'known by a lasting number');
  });

  test('dry docking: only pristine, from the pilot ashore; the docked galleon keeps its name, colour, security and runes', async () => {
    const { s, launch, boats, being, store, settle, press } = await harbour();
    const captain = s.person(1, 'Captain', 30, 60);
    const ship = launch(captain, 'tokuno ship deed', { x: 30, y: 30 });
    const pilot = s.world.mobilesInRange(0, 30, 30, 10).find((m) => m.npc)!;
    const first = store(ship.serial);
    s.world.relocate(captain, { x: 10, y: 30, z: 0 });
    boats().setHits(ship.serial, 99000);
    boats()
      .menu(being(captain), being(pilot))
      .find((one) => one.cliloc === 1116520)!
      .run();
    await settle();
    assert.equal(
      s.clilocs(captain).at(-1),
      1116324,
      'The ship must be fully repaired before it can be docked!',
    );
    boats().setHits(ship.serial, 100000);
    boats()
      .menu(being(captain), being(pilot))
      .find((one) => one.cliloc === 1116520)!
      .run();
    await settle();
    press(captain, 1);
    await settle();
    assert.equal(s.world.houses.size, 0, 'off the water');
    assert.equal(s.world.mobiles.has(pilot.serial), false, 'its pilot with it');
    const docked = [...s.world.items.all()].find((item) => item.data?.kind === 'dry docked ship')!;
    assert.equal(docked.data?.props?.['shipId'], first['id']);
    s.scripts.use(captain, docked);
    press(captain, 2);
    s.pick(captain, { x: 30, y: 30 });
    const again = [...s.world.houses.values()][0]!;
    assert.equal(
      store(again.serial)['id'],
      first['id'],
      'the same ship: its runes still lead to it',
    );
    assert.deepEqual(
      (store(again.serial)['paint'] as { base: number }).base,
      (first['paint'] as { base: number }).base,
    );
  });

  test('paint: a coat, darker with the next, only by the captain; the remover takes it off', async () => {
    const { s, launch, aboard, store } = await harbour();
    const captain = s.person(1, 'Captain', 30, 60);
    const ship = launch(captain, 'tokuno ship deed', { x: 30, y: 30 });
    aboard(captain, 30, 33);
    const pack = s.world.items.equippedOn(captain.serial, 21)!;
    const paint = (kind: string, hue: number) => {
      const item = s.scripts.being(captain).give(kind, 1)!;
      item.setHue(hue);
      s.scripts.use(captain, s.world.items.get(item.serial)!);
      s.pick(captain, { x: 30, y: 30 });
    };
    paint('boat paint', 276);
    assert.equal(
      s.clilocs(captain).at(-1),
      1116771,
      'You apply a fresh coat of paint to your ship.',
    );
    paint('boat paint', 276);
    assert.equal(s.world.houses.get(ship.serial) && s.scripts.engine.multiHue(ship.serial), 274);
    paint('boat paint', 36);
    assert.equal(s.clilocs(captain).at(-1), 1149826, 'another paint over this one is refused');
    paint('boat paint remover', 0);
    const base = (store(ship.serial)['paint'] as { base: number }).base;
    assert.equal(s.scripts.engine.multiHue(ship.serial), base, 'its own colour again');
    assert.ok(pack);
  });
});

describe('High Seas ships: the rowboat and the boats of before', () => {
  test('a rowboat keeps its deed, sails a tile a second, and dry docked is gone', async () => {
    const { s, launch, role, being, settle, press, boats } = await harbour();
    const sailor = s.person(1, 'Sailor', 30, 60);
    const rowboat = launch(sailor, 'rowboat deed', { x: 30, y: 30 });
    assert.equal(rowboat.multiId, 0x3c);
    assert.ok(
      [...s.world.items.all()].some((item) => item.data?.kind === 'rowboat deed'),
      'the deed is kept',
    );
    assert.equal(role(rowboat.serial, 'rudder').length, 2);
    s.world.relocate(sailor, { x: 30, y: 31, z: -5 });
    s.scripts.heard(sailor, 'forward');
    s.clock.advance(1100);
    assert.equal(rowboat.y, 28, 'a tile a second');
    s.scripts.heard(sailor, 'stop');
    s.world.relocate(sailor, { x: 10, y: 30, z: 0 });
    const rope = role(rowboat.serial, 'line')[0]!;
    boats()
      .thingMenu(being(sailor), s.scripts.thing(rope))
      .find((one) => one.cliloc === 1116520)!
      .run();
    await settle();
    press(sailor, 1);
    await settle();
    assert.equal(s.world.houses.size, 0);
    assert.equal(
      [...s.world.items.all()].some((item) => item.data?.kind === 'dry docked ship'),
      false,
      'nothing docked',
    );
  });

  test('a boat of before, under High Seas: no anchor, the tillerman is the helm, hit points', async () => {
    const { s, being, press, boats } = await harbour();
    const captain = s.person(1, 'Captain', 30, 60);
    const deed = being(captain).give('small ship deed', 1)!;
    s.scripts.use(captain, s.world.items.get(deed.serial)!);
    press(captain, 2);
    s.pick(captain, { x: 30, y: 30 });
    const ship = [...s.world.houses.values()][0]!;
    assert.equal(ship.fittings.length, 0, "none of the multi's own fittings beside its parts");
    s.world.relocate(captain, { x: 30, y: 33, z: -5 });
    s.scripts.heard(captain, 'drop anchor');
    assert.equal(s.clilocs(captain).includes(501444), false, 'no anchor in High Seas');
    const data = s.world.scriptData.get('boats')?.get(`boat:${ship.serial}`) as { tiller: number };
    s.scripts.use(captain, s.world.items.get(data.tiller)!);
    assert.equal(s.clilocs(captain).at(-1), 1116727, 'the tillerman is the helm');
    assert.equal(boats().describe(ship.serial)['hitsMax'], 25000);
  });

  test('before High Seas the ship faces north, there is no smooth movement and no hit points', async () => {
    const { s, being } = await harbour('sa');
    const captain = s.person(1, 'Captain', 30, 60);
    captain.client = { ...captain.client!, version: clientVersion(7, 0, 9, 0) };
    const deed = being(captain).give('small ship deed', 1)!;
    s.scripts.use(captain, s.world.items.get(deed.serial)!);
    s.pick(captain, { x: 30, y: 30 });
    const ship = [...s.world.houses.values()][0]!;
    assert.equal(ship.multiId, 0);
    s.world.relocate(captain, { x: 30, y: 31, z: -5 });
    s.scripts.heard(captain, 'forward one');
    assert.equal(ship.y, 29);
    assert.equal(s.packets(captain, 0xf6).length, 0, 'no 0xF6 before High Seas');
    assert.ok(s.packets(captain, 0x20).length > 0, "the pilot's own client told where they are");
    assert.equal(
      [...s.world.items.all()].some((item) => item.data?.kind === 'rowboat deed'),
      false,
    );
  });
});

describe('High Seas ships: the Sea Market, harbor masters and travel', () => {
  test('the rules there: no house, nothing marked, magic only onto a ship', async () => {
    const { s } = await harbour('hs', { wide: true });
    const market = s.world.services.get('sea-market') as unknown as {
      noHousing(spot: { map: number; x: number; y: number }): boolean;
      travelForbidden(
        how: string,
        spot: { map: number; x: number; y: number },
        ship: boolean,
      ): string | undefined;
    };
    assert.equal(market.noHousing({ map: 0, x: 4550, y: 2320 }), true);
    assert.equal(market.noHousing({ map: 4, x: 700, y: 1370 }), true, 'nor at the Tokuno Docks');
    assert.equal(market.noHousing({ map: 0, x: 4500, y: 2320 }), false);
    assert.ok(market.travelForbidden('recallTo', { map: 1, x: 4550, y: 2320 }, false));
    assert.equal(market.travelForbidden('recallTo', { map: 1, x: 4550, y: 2320 }, true), undefined);
    assert.ok(market.travelForbidden('mark', { map: 0, x: 4550, y: 2320 }, true));
  });

  test('its shipwright sells the galleons there and not elsewhere; its people are placed once', async () => {
    const { s, being } = await harbour('hs', { wide: true });
    const buyer = s.person(1, 'Buyer', 4550, 2305);
    const trade = s.world.services.get('trade') as unknown as {
      chooseMenu(viewer: Being, serial: number, index: number): void;
    };
    const shown = (x: number, y: number): string => {
      const keeper = s.npcs.spawn('shipwright', { map: 0, x, y, z: 0 }, 0)!;
      s.world.relocate(buyer, { x: x + 1, y, z: 0 });
      trade.chooseMenu(being(buyer), keeper.serial, 0); // Buy
      return s.packets(buyer, 0x74).at(-1)?.toString('latin1') ?? '';
    };
    assert.match(shown(4551, 2304), /tokuno ship deed/i, 'at the Sea Market');
    assert.doesNotMatch(shown(1400, 1600), /tokuno ship deed/i, 'not in Britain');
    const market = s.world.services.get('sea-market') as unknown as { place(): number };
    // Its three, its two crab fishers and the tavern keeper, the officer, and the docks alchemists: one at the market, five by the towns' docks (Britain's and Moonglow's came with Endless Journey).
    assert.equal(market.place(), 14, 'on Felucca: Trammel is not open here');
    assert.equal(market.place(), 0, 'and only once');
  });

  test('the dockmaster dry docks a ship within 100 tiles for 2,500 gold, and unloads its hold into a crate', async () => {
    const { s, being, launch, boats, role, settle, press } = await harbour('hs', { wide: true });
    const captain = s.person(1, 'Captain', 4560, 2306);
    const ship = launch(captain, 'tokuno ship deed', { x: 4600, y: 2300 });
    const master = s.npcs.spawn('dockmaster', { map: 0, x: 4562, y: 2306, z: 0 }, 0)!;
    s.world.relocate(captain, { x: 4561, y: 2306, z: 0 });
    // Its hold holds a crate of goods.
    const hold = role(ship.serial, 'hold')[0]!;
    const goods = s.world.items.create(0x0e3c, {
      kind: 'container',
      parent: hold.serial,
      x: 1,
      y: 1,
    });
    const pack = s.world.items.equippedOn(captain.serial, 21)!;
    s.world.items.create(0x0eed, { kind: 'container', parent: pack.serial, x: 1, y: 1 }, 6000);
    const market = s.world.services.get('sea-market') as unknown as {
      menu(viewer: Being, target: Being): { cliloc: number; run: () => void }[];
      thingMenu(viewer: Being, thing: Thing): { cliloc: number; run: () => void }[];
    };
    const entries = [
      ...boats().menu(being(captain), being(master)),
      ...market.menu(being(captain), being(master)),
    ];
    entries.find((one) => one.cliloc === 1116504)!.run(); // Retrieve Hold
    assert.equal(s.clilocs(captain).at(-1), 1116542, 'unloaded into a crate in the warehouse');
    assert.equal(being(captain).gold, 3500);
    const crate = [...s.world.items.all()].find((item) => item.data?.kind === 'shipping crate')!;
    const inCrate = s.world.items.get(goods.serial)!.place;
    assert.equal(inCrate.kind === 'container' ? inCrate.parent : 0, crate.serial);
    // Loaded back, from the crate's menu; empty, the crate goes.
    market
      .thingMenu(being(captain), s.scripts.thing(crate))
      .find((one) => one.cliloc === 1116521)!
      .run();
    const back = s.world.items.get(goods.serial)!.place;
    assert.equal(back.kind === 'container' ? back.parent : 0, hold.serial);
    assert.equal(s.world.items.get(crate.serial), undefined);
    // Dry docked: the hold must be empty first.
    s.world.items.delete(s.world.items.get(goods.serial)!);
    entries.find((one) => one.cliloc === 1149575)!.run(); // Dry Dock
    await settle();
    press(captain, 1);
    await settle();
    assert.equal(s.world.houses.size, 0, 'docked');
    assert.equal(being(captain).gold, 1000, 'for 2,500 gold');
  });

  test('a harbor master makes a ship rune for 100 gold from the bank, and abandons a ship, which sinks five minutes later', async () => {
    const { s, being, launch, boats, settle, press } = await harbour();
    const captain = s.person(1, 'Captain', 30, 60);
    const ship = launch(captain, 'tokuno ship deed', { x: 30, y: 30 });
    const master = s.npcs.spawn('harbormaster', { map: 0, x: 31, y: 60, z: 0 }, 0)!;
    being(captain).bankBox.add(0x0eed, 300);
    const runes = () =>
      [...s.world.items.all()].filter((item) => item.data?.props?.['shipRune'] !== undefined)
        .length;
    const before = runes();
    boats()
      .menu(being(captain), being(master))
      .find((one) => one.cliloc === 1149570)!
      .run();
    assert.equal(runes(), before + 1);
    assert.equal(being(captain).bankBox.gold, 200);
    boats()
      .menu(being(captain), being(master))
      .find((one) => one.cliloc === 1150110)!
      .run();
    await settle();
    press(captain, 1);
    await settle();
    assert.equal(s.clilocs(captain).at(-1), 1150111, 'abandoned');
    s.clock.advance(5 * 60 * 1000 + 1000);
    assert.equal(s.world.houses.has(ship.serial), false, 'sunk');
  });

  test("Recall on a ship's rune lands on its deck; on a rune of a ship gone, the ship cannot be found", async () => {
    const { s, launch, aboard, boats } = await harbour();
    const captain = s.person(1, 'Captain', 30, 60, { 25: 100 });
    const ship = launch(captain, 'tokuno ship deed', { x: 30, y: 30 });
    aboard(captain, 30, 33);
    s.scripts.heard(captain, 'forward one');
    s.world.relocate(captain, { x: 40, y: 60, z: 0 });
    const pack = s.world.items.equippedOn(captain.serial, 21)!;
    const rune = [...s.world.items.all()].find(
      (item) =>
        item.data?.props?.['shipRune'] !== undefined &&
        item.place.kind === 'container' &&
        item.place.parent === pack.serial,
    )!;
    s.cast(captain, 32, rune);
    s.clock.advance(1000);
    // The ship sailed a tile north (to 30, 29); its runes lead three tiles astern of its middle.
    assert.deepEqual([captain.x, captain.y], [30, 26]);
    boats().staff(ship.serial, { sink: true });
    s.world.relocate(captain, { x: 40, y: 60, z: 0 });
    s.cast(captain, 32, rune);
    assert.ok(s.clilocs(captain).includes(1116767), 'The ship could not be located.');
  });

  test('"start tracking" points to the nearest other ship', async () => {
    const { s, launch, aboard } = await harbour();
    const one = s.person(1, 'One', 20, 60);
    const two = s.person(2, 'Two', 50, 60);
    launch(one, 'tokuno ship deed', { x: 20, y: 30 });
    launch(two, 'tokuno ship deed', { x: 50, y: 30 });
    aboard(one, 20, 33);
    s.scripts.heard(one, 'start tracking');
    const arrow = s.packets(one, 0xba).at(-1)!;
    assert.ok(arrow, 'an arrow');
    assert.deepEqual([arrow[1], arrow.readUInt16BE(2), arrow.readUInt16BE(4)], [1, 50, 30]);
    s.scripts.heard(one, 'stop tracking');
    assert.equal(s.packets(one, 0xba).at(-1)![1], 0, 'and away');
  });

  test("a pilot's ship is shown as their mount to whoever comes to see them", async () => {
    const { s, launch, role, aboard } = await harbour();
    const captain = s.person(1, 'Captain', 30, 60);
    const ship = launch(captain, 'tokuno ship deed', { x: 30, y: 30 });
    aboard(captain, 30, 36);
    s.scripts.use(captain, role(ship.serial, 'wheel')[0]!);
    const newcomer = s.person(2, 'Newcomer', 10, 2);
    announceDeparture(s.world, newcomer);
    s.world.relocate(newcomer, { x: 30, y: 44, z: 0 });
    announceArrival(s.world, newcomer);
    const shown = s.packets(newcomer, 0x78).find((p) => p.readUInt32BE(3) === captain.serial);
    assert.ok(shown, 'the pilot is shown');
    assert.ok(shown.includes(Buffer.from([0x3e, 0x96, 0x19])), 'riding the ship');
  });
});

describe('High Seas ships: staff, the panel and the API', () => {
  test('GET /api/world lists ships apart from houses; /api/world/ships mends, sets hits and sinks', async () => {
    const { s, launch } = await harbour();
    const captain = s.person(1, 'Captain', 30, 60);
    const ship = launch(captain, 'tokuno ship deed', { x: 30, y: 30 });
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
    const world = (await api.reads['/api/world']!('boss' as never, new URLSearchParams())) as {
      ships: { serial: number; kind: string; hits: number }[];
      houses: { serial: number }[];
    };
    assert.deepEqual(
      world.ships.map((one) => [one.serial, one.kind, one.hits]),
      [[ship.serial, 'Tokuno ship', 100000]],
    );
    assert.equal(
      world.houses.some((one) => one.serial === ship.serial),
      false,
    );
    const act = async (body: object): Promise<string> => {
      const said = await api.actions['/api/world/ships']!.run(body as never, 'boss');
      return typeof said === 'string' ? said : (said as { message: string }).message;
    };
    // Any of its parts will do to find it.
    const wheel = [...s.world.items.all()].find(
      (item) => item.data?.props?.['shipPart'] === 'wheel',
    )!;
    assert.match(
      await act({ serial: wheel.serial, action: 'hits', hits: 40000 }),
      /40,000 of 100,000/,
    );
    assert.equal(ship.multiId, 0x34, 'its damage shown');
    assert.match(await act({ serial: ship.serial, action: 'repair' }), /100,000 of 100,000/);
    assert.match(await act({ serial: ship.serial, action: 'sink' }), /sunk/);
    assert.equal(s.world.houses.size, 0);
    assert.ok(s.events.some((e) => e.type === 'boats.sunk'));
    assert.ok(s.events.some((e) => e.type === 'boats.placed'));
  });

  test("the Britain Library's Britannia's Waters section offers the Britannian galleon from High Seas", async () => {
    const reward = COLLECTION.get('britannias waters')!.rewards.find(
      (one) => one.item === 'britannian ship deed',
    );
    assert.deepEqual(reward && [reward.points, reward.graphic, reward.label, reward.since], [
      10_000_000,
      0x14f4,
      1150017,
      'hs',
    ]);
    for (const era of ['ml', 'hs'] as const) {
      const { s, being } = await harbour(era);
      const hero = s.person(1, 'Hero', 30, 60);
      being(hero).save('libraryFriend', true);
      const collections = s.world.services.get('collections') as unknown as {
        addPlayerPoints(who: Being, key: string, points: number): void;
        open(who: Being, keeper: Being): void;
      };
      collections.addPlayerPoints(being(hero), 'britannias waters', 10_000_000);
      const sam = s.npcs.spawn('britanniawaters', { map: 0, x: 31, y: 60, z: 0 }, 0)!;
      collections.open(being(hero), being(sam));
      const [serial, open] = [...hero.gumps.entries()].at(-1)!;
      s.answer(hero, serial, open.typeId, 1); // Rewards
      const layout = s.packets(hero, 0xb0).at(-1)!.toString('latin1');
      const index = COLLECTION.get('britannias waters')!.rewards.indexOf(reward!);
      if (era === 'hs')
        assert.match(layout, new RegExp(` 1 0 ${200 + index} }`), 'offered in High Seas');
      else assert.doesNotMatch(layout, new RegExp(` 1 0 ${200 + index} }`), 'not before');
    }
  });
});

describe('Plotted courses', () => {
  /** A sea chart of the test's sea, its pixels its tiles, with pins at some spots. */
  const chart = (
    s: Awaited<ReturnType<typeof harbour>>['s'],
    m: Mobile,
    pins: [number, number][],
  ) => {
    const map = s.scripts.being(m).give('sea chart', 1)!;
    const maps = s.world.services.get('maps') as unknown as {
      show(
        map: Thing,
        facet: number,
        bounds: [number, number, number, number],
        w: number,
        h: number,
      ): void;
      pinWorld(map: Thing, x: number, y: number): void;
    };
    maps.show(map, 0, [0, 0, 64, 64], 64, 64);
    for (const [x, y] of pins) maps.pinWorld(map, x, y);
    return s.world.items.get(map.serial)!;
  };
  /** Drops something held on a thing or a mobile, as the client does. */
  const hand = (
    s: Awaited<ReturnType<typeof harbour>>['s'],
    m: Mobile,
    item: { serial: number; amount: number },
    onto: number,
  ) => {
    lift(s.world, m, item.serial, item.amount);
    drop(s.world, m, m.holding?.item.serial ?? 0, 0, 0, 0, onto);
  };

  test('before High Seas: a map given to the tillerman is the course; "start" sails it point by point, turning to each', async () => {
    const { s, being } = await harbour('sa');
    const captain = s.person(1, 'Captain', 30, 60);
    const deed = being(captain).give('small ship deed', 1)!;
    s.scripts.use(captain, s.world.items.get(deed.serial)!);
    s.pick(captain, { x: 30, y: 30 });
    const ship = [...s.world.houses.values()][0]!;
    const data = () =>
      s.world.scriptData.get('boats')?.get(`boat:${ship.serial}`) as {
        tiller: number;
        facing: number;
        nav?: number;
        course?: { points: number[][] };
      };
    s.world.relocate(captain, { x: 30, y: 33, z: -5 });
    // A blank map, and a map with no course, will not do.
    const blank = s.world.items.get(being(captain).give('sea chart', 1)!.serial)!;
    hand(s, captain, blank, data().tiller);
    assert.equal(s.clilocs(captain).at(-1), 502575, 'not a map, but a blank piece of paper');
    hand(s, captain, chart(s, captain, []), data().tiller);
    assert.equal(s.clilocs(captain).at(-1), 502576, 'no course on it');
    s.scripts.heard(captain, 'start');
    assert.equal(s.clilocs(captain).at(-1), 502513, 'I have seen no map, sir.');
    const map = chart(s, captain, [
      [30, 25],
      [36, 25],
    ]);
    hand(s, captain, map, data().tiller);
    assert.equal(s.clilocs(captain).at(-1), 502577, 'A map!');
    assert.ok(s.world.items.get(map.serial)?.place.kind === 'container', 'and handed back');
    assert.deepEqual(data().course?.points, [
      [30, 25],
      [36, 25],
    ]);
    s.scripts.heard(captain, 'nav');
    assert.equal(s.clilocs(captain).at(-1), 1042882, 'I have no current nav point.');
    s.scripts.heard(captain, 'start');
    s.clock.advance(1600);
    assert.deepEqual([ship.x, ship.y], [30, 25], 'at the first nav point');
    assert.ok(s.clilocs(captain).includes(1042875), 'Heading to nav point 2');
    s.clock.advance(4000);
    assert.equal(data().facing, 1, 'turned east for the second');
    assert.deepEqual([ship.x, ship.y], [36, 25]);
    assert.equal(s.clilocs(captain).at(-1), 502515, 'The course is completed, sir.');
    assert.equal(data().nav, -1);
    s.scripts.heard(captain, 'continue');
    assert.equal(s.clilocs(captain).at(-1), 1042551, "I don't see that navpoint, sir.");
    s.scripts.heard(captain, 'goto 9');
    assert.equal(s.clilocs(captain).at(-1), 1042551);
  });

  test('"single" stops at the nav point, bound for the next; "goto" sails on from it', async () => {
    const { s, being } = await harbour('sa');
    const captain = s.person(1, 'Captain', 30, 60);
    const deed = being(captain).give('small ship deed', 1)!;
    s.scripts.use(captain, s.world.items.get(deed.serial)!);
    s.pick(captain, { x: 30, y: 30 });
    const ship = [...s.world.houses.values()][0]!;
    const data = () =>
      s.world.scriptData.get('boats')?.get(`boat:${ship.serial}`) as {
        tiller: number;
        nav?: number;
      };
    s.world.relocate(captain, { x: 30, y: 33, z: -5 });
    hand(
      s,
      captain,
      chart(s, captain, [
        [30, 27],
        [30, 24],
      ]),
      data().tiller,
    );
    s.scripts.heard(captain, 'single 1');
    s.clock.advance(2000);
    assert.deepEqual([ship.x, ship.y], [30, 27]);
    assert.equal(s.clilocs(captain).at(-1), 1042874, 'We have arrived at nav point 1');
    assert.equal(data().nav, 1, 'bound for the next');
    s.scripts.heard(captain, 'nav');
    assert.equal(s.clilocs(captain).at(-1), 1042883, 'My current destination navpoint is nav 2.');
    s.scripts.heard(captain, 'continue');
    s.clock.advance(2000);
    assert.deepEqual([ship.x, ship.y], [30, 24]);
  });

  test("from High Seas a galleon's pilot takes the map, and only from one of its crew; diagonal legs sail diagonally", async () => {
    const { s, launch, aboard, boats } = await harbour();
    const captain = s.person(1, 'Captain', 30, 60);
    const ship = launch(captain, 'tokuno ship deed', { x: 30, y: 30 });
    const pilot = s.world.mobilesInRange(0, 30, 30, 10).find((m) => m.npc)!;
    aboard(captain, 30, 30);
    const stranger = s.person(2, 'Stranger', 10, 2);
    aboard(stranger, 31, 30);
    hand(s, stranger, chart(s, stranger, [[33, 27]]), pilot.serial);
    assert.equal(boats().describe(ship.serial)['course'], null, "a passenger's map is not taken");
    hand(s, captain, chart(s, captain, [[33, 27]]), pilot.serial);
    assert.ok(s.clilocs(captain).includes(502577), 'A map!');
    s.scripts.heard(captain, 'start');
    s.clock.advance(1000);
    assert.deepEqual([ship.x, ship.y], [33, 27], 'three tiles forward right, facing north still');
    assert.equal(boats().describe(ship.serial)['facing'], 'north');
  });
});

describe("High Seas ships: Corgul's island", () => {
  test("with the island's map aboard, a galleon is carried onto the island's sea clear of its edge, and back out beyond the waters it came from", async () => {
    const { s, being, launch, boats } = await harbour('hs', { wide: true });
    // The test's content has few creatures: Corgul stands on a skeleton's numbers.
    s.world.content = {
      ...s.world.content,
      creatures: {
        ...s.world.content.creatures,
        corgulthesoulbinder: s.world.content.creatures['skeleton']!,
      },
    };
    const bosses = s.world.services.get('sea-bosses') as unknown as {
      placeAltars(): number;
      status(): { altars: { map: number; island: { x: number; y: number } | null }[] };
    };
    assert.equal(bosses.placeAltars(), 1);
    const altar = s.world.items.at(0, 2453, 865)[0]!;
    const giver = s.person(1, 'Giver', 2453, 866);
    const offering = being(giver).give('treasure map', 1)!;
    const atlas = being(giver).give('map of the world', 1)!;
    s.scripts.use(giver, altar);
    s.pick(giver, s.world.items.get(offering.serial)!);
    s.scripts.use(giver, altar);
    withLuck(0.5, () => s.pick(giver, s.world.items.get(atlas.serial)!));
    const pin = bosses.status().altars[0]!.island!;
    assert.deepEqual(pin, { x: 4290, y: 2725 });
    const rect = { x: pin.x - 93, y: pin.y - 93 };
    // Edged a tile into the waters about the pin, facing east.
    s.world.relocate(giver, { x: rect.x - 1, y: pin.y + 40, z: -5 });
    const ship = launch(giver, 'tokuno ship deed', { x: rect.x - 1, y: pin.y }, 4);
    s.world.relocate(giver, { x: rect.x - 1, y: pin.y + 1, z: -5 });
    const at = () => {
      const info = boats().describe(ship.serial)!;
      return { x: info['x'] as number, y: info['y'] as number };
    };
    s.scripts.heard(giver, 'forward one');
    s.clock.advance(3000);
    // Set down four tiles within the island's sea, not at its edge, where it would be carried straight back.
    assert.deepEqual(at(), { x: 6337 + 4, y: 1156 + 93 });
    s.clock.advance(6000);
    assert.deepEqual(at(), { x: 6337 + 4, y: 1156 + 93 }, 'and left there');
    // Away west at full speed, faster than the tide looks: carried back just west of the waters about the pin.
    s.scripts.heard(giver, 'come about');
    s.clock.advance(5000);
    s.scripts.heard(giver, 'forward');
    s.clock.advance(4000);
    assert.ok(
      at().x < rect.x && at().x >= rect.x - 20,
      `carried back west of the waters (${at().x})`,
    );
    assert.equal(at().y, pin.y);
    s.scripts.heard(giver, 'forward');
    s.clock.advance(6000);
    assert.ok(at().x < rect.x - 20, 'and sailing on, not carried off again');
  });
});
