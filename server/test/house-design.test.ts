import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { PacketReader } from '@uojs/protocol';
import type { Being, Thing } from '../src/scripting/index.ts';
import { designCommand, designQuery } from '../src/network/handlers/house-design.ts';
import { houseDesign } from '../src/network/outgoing/house-design.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { lift } from '../src/world/inventory.ts';
import { MultiData } from '../src/world/multis.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { TileData } from '../src/world/tile-data.ts';
import { scene } from './support/scene.ts';
import { DOOR_CLOSED, FLOOR, SIGN, TEST_HOUSE, WALL } from './support/terrain.ts';

const GOLD = 0x0eed;
const FOUNDATION = 0x13ec;
const STAIRS = 7600;
const DARK_WALL = 10;
const METAL_DOOR = 1657;
const TELEPORTER = 0x181d;
const VASE = 0x0b46;

/** multi.idx and multi.mul with the test's classic house, a 7x7 foundation (its border alone, as the client's are) and a short flight of stairs. */
function multiFiles(): MultiData {
  const multis = new Map<
    number,
    [itemId: number, x: number, y: number, z: number, flags: number][]
  >();
  const house: [number, number, number, number, number][] = [[1, 0, 0, 0, 0]];
  for (let x = -2; x <= 2; x++) {
    for (let y = -2; y <= 2; y++) {
      house.push([FLOOR, x, y, 0, 1]);
      if ((Math.abs(x) === 2 || Math.abs(y) === 2) && !(x === 0 && y === 2))
        house.push([WALL, x, y, 0, 1]);
    }
  }
  house.push([DOOR_CLOSED, 0, 2, 0, 0], [SIGN, 2, 3, 0, 0]);
  multis.set(TEST_HOUSE, house);
  const foundation: [number, number, number, number, number][] = [];
  for (let x = -3; x <= 3; x++)
    for (let y = -3; y <= 3; y++)
      if (Math.abs(x) === 3 || Math.abs(y) === 3) foundation.push([0x63, x, y, 0, 1]);
  multis.set(FOUNDATION, foundation);
  multis.set(STAIRS, [
    [0x751, 0, 0, 0, 1],
    [0x750, 0, -1, 0, 1],
    [0x751, 0, -1, 5, 1],
  ]);
  const top = Math.max(...multis.keys());
  const index = Buffer.alloc((top + 1) * 12);
  for (let i = 0; i <= top; i++) index.writeInt32LE(-1, i * 12);
  const chunks: Buffer[] = [];
  let offset = 0;
  for (const [id, parts] of multis) {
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
  return MultiData.parse(index, Buffer.concat(chunks));
}

/** The test's tile data, with walls, doors and stairs of the design tool as tall as the client's. */
function withPieces(base: TileData | undefined): TileData {
  const walls = new Set([
    DARK_WALL,
    METAL_DOOR,
    METAL_DOOR + 1,
    0x63,
    0x64,
    0x65,
    0x66,
    WALL,
    DOOR_CLOSED,
  ]);
  const tall = (id: number): number => (walls.has(id) ? 20 : id === 0x750 || id === 0x751 ? 5 : 0);
  const over = Object.create(base ?? null) as TileData;
  over.itemHeight = (id: number) => tall(id) || (base?.itemHeight(id) ?? 0);
  over.itemCalcHeight = (id: number) => tall(id) || (base?.itemCalcHeight(id) ?? 0);
  over.itemFlag = (id: number) =>
    walls.has(id) ? 0x10 | 0x40 : id === 0x750 || id === 0x751 ? 0x200 : (base?.itemFlag(id) ?? 0);
  // The rest of what the client's data says of a graphic, read by whatever else asks (a buyer's burden, a worn thing's layer, a name).
  over.itemWeight = (id: number) => base?.itemWeight(id) ?? 0;
  over.itemQuality = (id: number) => base?.itemQuality(id) ?? 0;
  over.itemName = (id: number) => base?.itemName(id) ?? '';
  return over;
}

async function town(era: 'aos' | 'hs' = 'aos') {
  const s = scene();
  s.world.multis = multiFiles();
  s.world.tileData = withPieces(s.world.tileData);
  s.world.setEra(era, { by: 'a test', backup: null });
  const houses = new HouseSystem(s.world, s.loop);
  s.scripts.attach({ houses });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    graphic === GOLD ? { layer: 0, container: false, stackable: true } : traits(graphic);
  const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  const press = (who: Mobile, button: number): void => {
    const [serial, open] = [...who.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, `${who.name} has no window open`);
    s.answer(who, serial, open.typeId, button);
  };
  const being = (who: Mobile): Being => s.scripts.being(who);
  const design = () =>
    s.world.services.get('house-design') as unknown as {
      command(who: Being, code: number, numbers: readonly number[]): void;
      signButtons(by: Being, house: number): { label: string; run: () => void }[];
      stepOn(teleporter: Thing, who: Being): void;
      isDesigning(who: Being): boolean;
    };
  const record = (house: number) =>
    s.world.scriptData.get('house-design')?.get(`foundation:${house}`) as
      | {
          design: { pieces: { graphic: number; x: number; y: number; z: number }[] };
          current: { pieces: unknown[]; fixtures: unknown[]; revision: number };
          fixtures: number[];
          post?: number;
        }
      | undefined;
  const houseData = (house: number) =>
    s.world.scriptData.get('houses')?.get(`house:${house}`) as {
      price: number;
      crate?: number;
      lockdowns: Record<string, number>;
    };
  /** Buys and places a 7x7 foundation centred on 40, 40 with the placement tool. */
  const placeFoundation = async (owner: Mobile): Promise<number> => {
    const tool = being(owner).give('house placement tool', 1)!;
    s.scripts.use(owner, s.world.items.get(tool.serial)!);
    press(owner, 2); // 2-Story Customizable Houses
    press(owner, 1); // 7x7
    s.pick(owner, { x: 40, y: 44 });
    await settle();
    press(owner, 1); // Okay
    await settle();
    const house = [...s.world.houses.values()].find((one) => one.multiId === FOUNDATION);
    assert.ok(house, 'the foundation stands');
    return house.serial;
  };
  return { s, houses, settle, press, being, design, record, houseData, placeFoundation };
}

/** Reads a 0xD8 packet back as ClassicUO does (PacketHandlers.CustomHouse): every piece, from the house's centre. */
function readDesign(
  packet: Buffer,
  bounds: { minX: number; minY: number; maxY: number },
): { id: number; x: number; y: number; z: number }[] {
  let at = 15;
  const planes = packet[at++]!;
  const pieces: { id: number; x: number; y: number; z: number }[] = [];
  for (let i = 0; i < planes; i++) {
    const header = packet.readUInt32BE(at);
    at += 4;
    const dlen = ((header & 0xff0000) >> 16) | ((header & 0xf0) << 4);
    const clen = ((header & 0xff00) >> 8) | ((header & 0x0f) << 8);
    const planeZ = (header & 0x0f000000) >> 24;
    const mode = (header >>> 28) & 0xf;
    const raw = inflateSync(packet.subarray(at, at + clen));
    at += clen;
    assert.equal(raw.length, dlen);
    if (mode === 0) {
      for (let p = 0; p + 5 <= raw.length; p += 5)
        pieces.push({
          id: raw.readUInt16BE(p),
          x: raw.readInt8(p + 2),
          y: raw.readInt8(p + 3),
          z: raw.readInt8(p + 4),
        });
      continue;
    }
    const z = planeZ > 0 ? ((planeZ - 1) % 4) * 20 + 7 : 0;
    const [offX, offY, height] =
      planeZ <= 0
        ? [bounds.minX, bounds.minY, bounds.maxY - bounds.minY + 2]
        : planeZ <= 4
          ? [bounds.minX + 1, bounds.minY + 1, bounds.maxY - bounds.minY]
          : [bounds.minX, bounds.minY, bounds.maxY - bounds.minY + 1];
    for (let i2 = 0; i2 * 2 < raw.length; i2++) {
      const id = raw.readUInt16BE(i2 * 2);
      if (id !== 0)
        pieces.push({ id, x: Math.floor(i2 / height) + offX, y: (i2 % height) + offY, z });
    }
  }
  return pieces;
}

const sortPieces = <T extends { x: number; y: number; z: number }>(list: T[]): T[] =>
  [...list].sort((a, b) => a.x - b.x || a.y - b.y || a.z - b.z);

describe('houses built to their own design', () => {
  test('the compressed design is what ClassicUO reads back: planes for each storey and lists for what lies between', () => {
    const bounds = { minX: -3, minY: -3, maxX: 3, maxY: 4 };
    const pieces = [
      { id: 0x63, x: -3, y: -3, z: 0 }, // the ground's plane
      { id: 0x751, x: 1, y: 4, z: 0 },
      { id: 0x519, x: 0, y: 0, z: 7 }, // a floor of the first storey
      { id: DARK_WALL, x: 2, y: -1, z: 27 }, // a wall of the second
      { id: 0x751, x: -1, y: 1, z: 12 }, // a stair, between
    ];
    const floors = new Set([0x519]);
    const packet = houseDesign(0x40000001, 5, pieces, bounds, (id) => floors.has(id));
    assert.equal(packet[0], 0xd8);
    assert.equal(packet.readUInt16BE(1), packet.length);
    assert.equal(packet[3], 0x03, 'compressed');
    assert.equal(packet.readUInt32BE(5), 0x40000001);
    assert.equal(packet.readUInt32BE(9), 5);
    assert.equal(packet.readUInt16BE(13), pieces.length);
    assert.deepEqual(
      sortPieces(readDesign(packet.subarray(2), { minX: -3, minY: -3, maxY: 3 })),
      sortPieces(pieces),
    );
  });

  test('a foundation is bought from the placement tool, with its steps, its sign on a hanger and post, and its design shown', async () => {
    const { s, houses, being, record, houseData, design, placeFoundation } = await town();
    const owner = s.person(1, 'Owner', 40, 46);
    being(owner).bankBox.add(GOLD, 60000);
    const serial = await placeFoundation(owner);
    assert.equal(being(owner).bankBox.gold, 60000 - 33000);
    assert.equal(houseData(serial).price, 33000);
    const kept = record(serial)!;
    // The border, and six steps along the row south of it.
    assert.equal(
      kept.design.pieces.filter((piece) => piece.graphic === 0x751 && piece.y === 4).length,
      6,
    );
    assert.equal(kept.design.pieces.filter((piece) => piece.z === 0 && piece.y < 4).length, 24);
    const fittings = s.scripts.engine.fittingsOf(serial).map((one) => one.graphic);
    assert.ok(
      fittings.includes(SIGN) && fittings.includes(2968) && fittings.includes(9),
      'sign, hanger and post',
    );
    // Walked on as designed: the steps are part of the house.
    assert.equal(houses.houseAt(0, 41, 44)?.serial, serial);
    assert.equal(houses.designOf(serial)?.revision, kept.current.revision);
    // The sign offers the Customize page to its owner only.
    assert.deepEqual(
      design()
        .signButtons(being(owner), serial)
        .map((one) => one.label),
      [
        'Customize This House',
        'Change House Sign Hanger',
        'Change Signpost',
        'Change Foundation Style',
      ],
    );
    const stranger = s.person(2, 'Stranger', 30, 30);
    assert.deepEqual(design().signButtons(being(stranger), serial), []);
    // A client told of the house asks for its design, and is shown it.
    const conn = {
      mobile: stranger,
      ctx: { world: s.world, scripts: s.scripts, houses },
      send: () => undefined,
    };
    designQuery(conn as never, serial);
    const shown = s.packets(stranger, 0xd8).at(-1);
    assert.ok(shown, 'the design is sent');
    assert.equal(
      readDesign(Buffer.from(shown.subarray(2)), { minX: -3, minY: -3, maxY: 3 }).length,
      kept.current.pieces.length,
    );
  });

  test('designing: all is put away, the owner builds through the client, and committing pays per piece, makes the doors and teleporters, and crates what has no room', async () => {
    const { s, houses, settle, press, being, design, record, houseData, placeFoundation } =
      await town();
    const owner = s.person(1, 'Owner', 40, 46);
    being(owner).bankBox.add(GOLD, 60000);
    const serial = await placeFoundation(owner);
    // A vase locked down where a wall will go, and a stranger inside.
    s.world.relocate(owner, { x: 40, y: 40, z: 7 });
    const vase = s.world.items.create(VASE, { kind: 'world', map: 0, x: 41, y: 40, z: 7 });
    s.scripts.heard(owner, 'I wish to lock this down');
    s.pick(owner, vase);
    assert.equal(s.clilocs(owner).at(-1), 501721, 'Locked down!');
    const stranger = s.person(2, 'Stranger', 39, 41);
    const coin = s.world.items.create(GOLD, { kind: 'world', map: 0, x: 38, y: 38, z: 7 }, 5);

    design().signButtons(being(owner), serial)[0]!.run();
    assert.equal(design().isDesigning(being(owner)), true);
    const begin = s.packets(owner, 0xbf).find((p) => p.readUInt16BE(3) === 0x20 && p[9] === 4);
    assert.ok(begin, 'the design tool opens');
    assert.ok(s.packets(owner, 0xd8).length > 0, 'and the design is shown');
    assert.deepEqual([owner.x, owner.y, owner.z], [40, 40, 7]);
    assert.equal(
      houses.houseAt(0, stranger.x, stranger.y),
      undefined,
      'the stranger is put out of doors',
    );
    assert.notDeepEqual(
      [s.world.items.get(coin.serial)?.place],
      [{ kind: 'world', map: 0, x: 38, y: 38, z: 7 }],
      'and what lay loose',
    );
    assert.equal(
      s.scripts.thing(s.world.items.get(vase.serial)!).hidden,
      true,
      'what is locked down is put away',
    );
    // Walking through walls, within the plot.
    assert.deepEqual(s.world.tryStep(owner, 0), { x: 40, y: 39, z: 7 });
    owner.x = 37 + 1;
    assert.equal(s.world.tryStep(owner, 6), undefined, 'not off the plot');
    owner.x = 40;
    // No speaking.
    assert.equal(typeof s.world.forbidden?.('speak', owner, 'hello'), 'string');
    assert.equal(
      s.clilocs(owner).at(-1),
      1061925,
      'You cannot speak while customizing your house.',
    );

    const before = record(serial)!.design.pieces.length;
    const command = (code: number, ...numbers: number[]): void => {
      // As the client sends it: 0xD7, the player, the command, each number a zero and four bytes, and 0x0A.
      const body = Buffer.alloc(4 + 2 + numbers.length * 5 + 1);
      body.writeUInt32BE(owner.serial, 0);
      body.writeUInt16BE(code, 4);
      numbers.forEach((n, i) => body.writeInt32BE(n, 7 + i * 5));
      body[body.length - 1] = 0x0a;
      const reader = new PacketReader(body);
      reader.u32();
      designCommand(
        { mobile: owner, ctx: { world: s.world, scripts: s.scripts } } as never,
        reader.u16(),
        reader,
      );
    };
    command(0x06, DARK_WALL, 0, -2); // a wall
    command(0x06, DARK_WALL, 1, 0); // where the vase stood
    command(0x06, GOLD, 2, 2); // not a building piece
    command(0x06, METAL_DOOR, 0, 3); // a door in the south wall
    command(0x06, TELEPORTER, -2, -2);
    command(0x06, TELEPORTER, 2, -2);
    let now = record(serial)!.design.pieces;
    assert.equal(now.length, before + 5, 'five pieces built, the coin refused');
    assert.ok(
      now.some(
        (piece) => piece.graphic === DARK_WALL && piece.x === 0 && piece.y === -2 && piece.z === 7,
      ),
      'on the first floor, at height 7',
    );
    // The foundation's own border cannot be taken away; a wall can, and dirt is left in its place.
    command(0x05, 0x63, -3, -3, 0);
    assert.equal(record(serial)!.design.pieces.length, before + 5);
    command(0x02); // back up
    command(0x05, DARK_WALL, 0, -2, 7);
    now = record(serial)!.design.pieces;
    assert.ok(!now.some((piece) => piece.graphic === DARK_WALL && piece.x === 0 && piece.y === -2));
    assert.ok(
      now.some(
        (piece) => piece.graphic === 0x31f4 && piece.x === 0 && piece.y === -2 && piece.z === 7,
      ),
      'dirt where it was',
    );
    command(0x03); // restore the backup
    assert.ok(
      record(serial)!.design.pieces.some(
        (piece) => piece.graphic === DARK_WALL && piece.x === 0 && piece.y === -2,
      ),
      'the backup has the wall',
    );
    // Stairs, a multi of pieces; the second floor.
    command(0x0d, STAIRS, -1, 1);
    assert.equal(
      record(serial)!.design.pieces.filter(
        (piece) => piece.x === -1 && piece.y <= 1 && piece.y >= 0 && piece.z >= 7,
      ).length,
      3,
    );
    command(0x05, 0x751, -1, 0, 12); // the top of the stairs takes the flight with it
    assert.equal(
      record(serial)!.design.pieces.filter(
        (piece) =>
          (piece.graphic === 0x750 || piece.graphic === 0x751) && piece.x === -1 && piece.y < 4,
      ).length,
      0,
    );
    command(0x12, 2);
    assert.equal(owner.z, 27, 'on the second floor');
    command(0x12, 1);

    // Committing: 500 for each piece more than the house has now.
    const bank = being(owner).bankBox;
    const goldBefore = bank.gold;
    command(0x04);
    press(owner, 1); // OKAY
    await settle();
    assert.equal(design().isDesigning(being(owner)), false);
    // Five pieces built, and the dirt left where the four steps of the flight were (the test foundation has no floor of its own).
    assert.equal(goldBefore - bank.gold, 9 * 500);
    assert.equal(houseData(serial).price, 33000 + 4500);
    assert.equal(
      s.clilocs(owner).includes(1060398),
      true,
      '~1_AMOUNT~ gold has been withdrawn from your bank box.',
    );
    const kept = record(serial)!;
    assert.equal(kept.current.fixtures.length, 3, 'a door and two teleporters');
    const door = s.scripts.engine.fittingsOf(serial).find((one) => one.graphic === METAL_DOOR);
    assert.ok(door, 'the door is a real door');
    const teleporters = s.scripts.engine
      .fittingsOf(serial)
      .filter((one) => one.kind === 'house teleporter');
    assert.equal(teleporters.length, 2);
    assert.equal(teleporters[0]!.data['target'], teleporters[1]!.serial, 'linked to each other');
    assert.equal(teleporters[1]!.data['target'], teleporters[0]!.serial);
    // The house stands as designed: its wall blocks the way.
    assert.ok(
      houses
        .designOf(serial)!
        .pieces.some((piece) => piece.id === DARK_WALL && piece.x === 0 && piece.y === -2),
    );
    // The vase had no room left: into the moving crate, which is out of sight.
    const crate = s.world.items.get(houseData(serial).crate!);
    assert.ok(crate, 'a moving crate');
    assert.equal(s.scripts.thing(crate).hidden, true);
    // Not as a crate, which would stop whoever steps below the sign though nobody sees it.
    assert.equal(crate.itemId, 0x0e75);
    assert.ok(s.world.items.isWithin(s.world.items.get(vase.serial)!, crate), 'the vase is in it');
    assert.equal(
      s.scripts.thing(s.world.items.get(vase.serial)!).fixed,
      false,
      'no longer locked down',
    );
    assert.equal(houseData(serial).lockdowns[String(vase.serial)], undefined);
    assert.equal(houses.houseAt(0, owner.x, owner.y), undefined, 'the owner is out of doors');
    assert.equal(owner.walkArea, undefined);
    assert.ok(
      s.packets(owner, 0xbf).some((p) => p.readUInt16BE(3) === 0x20 && p[9] === 5),
      'the tool closes',
    );

    // The crate: brought out only inside; only the owner takes from it; empty, it goes.
    const houses2 = s.world.services.get('houses') as unknown as {
      useSign(sign: Thing, by: Being): void;
    };
    const sign = s.scripts.engine.fittingsOf(serial).find((one) => one.graphic === SIGN)!;
    // Demolishing is not offered while the crate is there.
    const relocate = (): void => {
      houses2.useSign(sign, being(owner));
      press(owner, 47); // CUSTOMIZE
      press(owner, 36); // Relocate Moving Crate
    };
    relocate();
    assert.equal(s.clilocs(owner).at(-1), 502092, 'You must be in your house to do this.');
    s.world.relocate(owner, { x: 39, y: 40, z: 7 });
    relocate();
    assert.equal(s.scripts.thing(s.world.items.get(crate.serial)!).hidden, false, 'brought out');
    assert.equal(s.world.items.get(crate.serial)!.itemId, 0x0e3d, 'a crate again');
    const visitor = s.person(3, 'Visitor', 39, 41);
    const box = s.world.items.childrenOf(crate.serial)[0]!;
    assert.notEqual(
      lift(s.world, visitor, vase.serial, 1),
      undefined,
      'a visitor may not take from it',
    );
    assert.equal(lift(s.world, owner, vase.serial, 1), undefined, 'the owner may');
    s.scripts.thing(s.world.items.get(vase.serial)!).putIn(being(owner).pack!);
    void box;
    await settle();
    s.clock.advance(31_000);
    assert.equal(s.world.items.get(crate.serial), undefined, 'the empty crate is gone');
  });

  test('a teleporter carries whoever stands on it a second to its pair, by its access level', async () => {
    const { s, settle, press, being, design, placeFoundation } = await town();
    const owner = s.person(1, 'Owner', 40, 46);
    being(owner).bankBox.add(GOLD, 60000);
    const serial = await placeFoundation(owner);
    design().signButtons(being(owner), serial)[0]!.run();
    design().command(being(owner), 0x06, [TELEPORTER, -2, -2]);
    design().command(being(owner), 0x06, [TELEPORTER, 2, 0]);
    design().command(being(owner), 0x04, []);
    press(owner, 1);
    await settle();
    const [one, two] = s.scripts.engine
      .fittingsOf(serial)
      .filter((thing) => thing.kind === 'house teleporter');
    assert.ok(one && two);
    s.world.relocate(owner, { x: 38, y: 38, z: 7 });
    design().stepOn(one, being(owner));
    s.clock.advance(1100);
    assert.deepEqual([owner.x, owner.y], [42, 40], 'across to the other');
    // A stranger, not on the access list of a private house, may not.
    const stranger = s.person(2, 'Stranger', 38, 38, {});
    s.world.relocate(stranger, { x: 38, y: 38, z: 7 });
    design().stepOn(one, being(stranger));
    s.clock.advance(1100);
    assert.equal(s.clilocs(stranger).at(-1), 1115577);
    assert.deepEqual([stranger.x, stranger.y], [38, 38]);
  });

  test('from High Seas a house teleporter takes nobody carrying a trade order (city-trades.ts); without one, it does', async () => {
    const { s, settle, press, being, design, placeFoundation } = await town('hs');
    const owner = s.person(1, 'Owner', 40, 46);
    being(owner).bankBox.add(GOLD, 60000);
    const serial = await placeFoundation(owner);
    design().signButtons(being(owner), serial)[0]!.run();
    design().command(being(owner), 0x06, [TELEPORTER, -2, -2]);
    design().command(being(owner), 0x06, [TELEPORTER, 2, 0]);
    design().command(being(owner), 0x04, []);
    press(owner, 1);
    await settle();
    const [one] = s.scripts.engine
      .fittingsOf(serial)
      .filter((thing) => thing.kind === 'house teleporter');
    assert.ok(one);
    // Carrying a trade order's crate: refused.
    const crate = being(owner).pack!.add('trade order crate', 1, { apart: true })!;
    being(owner).save('cityTrades', { crate: crate.serial });
    s.world.relocate(owner, { x: 38, y: 38, z: 7 });
    design().stepOn(one, being(owner));
    s.clock.advance(1100);
    assert.equal(
      s.clilocs(owner).at(-1),
      1151733,
      'You cannot do that while carrying a Trade Order.',
    );
    assert.deepEqual([owner.x, owner.y], [38, 38]);
    // The order given up: across to the other.
    crate.remove();
    being(owner).save('cityTrades', {});
    design().stepOn(one, being(owner));
    s.clock.advance(1100);
    assert.deepEqual([owner.x, owner.y], [42, 40]);
  });

  test('a classic house is made customizable: its price back, the foundation paid, what it kept crated, its lists carried over', async () => {
    const { s, settle, press, being, record, houseData } = await town();
    const owner = s.person(1, 'Owner', 40, 46);
    being(owner).bankBox.add(GOLD, 100000);
    const tool = being(owner).give('house placement tool', 1)!;
    s.scripts.use(owner, s.world.items.get(tool.serial)!);
    press(owner, 1); // Classic Houses
    press(owner, 1); // stone-and-plaster
    s.pick(owner, { x: 40, y: 44 });
    await settle();
    press(owner, 1);
    await settle();
    const old = [...s.world.houses.values()][0]!;
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    const vase = s.world.items.create(VASE, { kind: 'world', map: 0, x: 41, y: 40, z: 0 });
    s.scripts.heard(owner, 'I wish to lock this down');
    s.pick(owner, vase);
    const gold = being(owner).bankBox.gold;
    const houses = s.world.services.get('houses') as unknown as {
      useSign(sign: Thing, by: Being): void;
    };
    const sign = s.scripts.engine.fittingsOf(old.serial).find((one) => one.graphic === SIGN)!;
    houses.useSign(sign, being(owner));
    press(owner, 47); // CUSTOMIZE
    press(owner, 6); // Convert Into Customizable House
    await settle();
    press(owner, 1); // Okay
    await settle();
    const made = [...s.world.houses.values()].find((one) => one.multiId === FOUNDATION);
    assert.ok(made, 'a foundation in its place');
    assert.equal(s.world.houses.has(old.serial), false);
    assert.deepEqual([made.x, made.y, made.owner], [40, 40, owner.serial]);
    assert.equal(being(owner).bankBox.gold - gold, 36750 - 33000, 'the difference back');
    assert.ok(record(made.serial), 'ready to be designed');
    const crate = s.world.items.get(houseData(made.serial).crate!)!;
    assert.ok(
      s.world.items.isWithin(s.world.items.get(vase.serial)!, crate),
      'the vase is in its crate',
    );
  });
});
