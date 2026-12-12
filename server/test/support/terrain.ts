import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { MapDefinition, StartCity } from '../../src/world/definitions.ts';
import { TileData } from '../../src/world/tile-data.ts';
import { TileMatrix } from '../../src/world/tile-matrix.ts';

/**
 * A 64x64 test map of flat grass at height 0 with these features:
 *   (12,10) wall            (10,12) two-high stair step
 *   (20,10) water           (30,10) land raised into a cliff
 *   (40,10) gentle slope up to the east
 *   (20,30)-(20,38) a wall nine tiles long, to walk round
 */
export const SIZE = 64;
export const GRASS = 3;
export const WATER = 0xa8;
export const WALL = 0x100;
export const STAIR = 0x200;

const F_WALL = 0x10;
const F_IMPASSABLE = 0x40;
const F_WET = 0x80;
const F_SURFACE = 0x200;
const F_NO_SHOOT = 0x2000;
const F_BRIDGE = 0x400;
const F_GENERIC = 0x800;
const F_CONTAINER = 0x200000;
const F_WEARABLE = 0x400000;
const F_DOOR = 0x20000000;

export const FLOOR = 0x300;
export const DOOR_CLOSED = 0x6a5;
export const SIGN = 0xbd2;
export const TEST_HOUSE = 0x64;

export const TEST_MAPS: readonly MapDefinition[] = [
  { id: 0, name: 'Test', fileIndex: 0, width: SIZE, height: SIZE },
];

export const TEST_CITIES: readonly StartCity[] = [
  { city: 'Near', building: 'Field', description: 0, map: 0, x: 10, y: 10, z: 0 },
  { city: 'Far', building: 'Field', description: 0, map: 0, x: 50, y: 50, z: 0 },
];

/** What the test client calls a few graphics, written as the real file writes them. */
const ITEM_NAMES: Readonly<Record<number, string>> = {
  0x0eed: 'gold coin',
  0x0e75: 'backpack',
  0x0f52: 'Dagger',
  0x0e76: 'Pack_On_The_Back',
};

/** What the test client calls its kinds of ground. */
const LAND_NAMES: Readonly<Record<number, string>> = { [GRASS]: 'grass', [WATER]: 'water' };

/** tiledata.mul in the pre-7.0.9 layout (32-bit flags) with 0x4000 items. */
function buildTileData(): Buffer {
  const land = new Map<number, number>([[WATER, F_IMPASSABLE | F_WET]]);
  // For wearable items, the layer goes in the byte tiledata calls quality.
  const items = new Map<number, { flags: number; height?: number; layer?: number }>([
    [WALL, { flags: F_WALL | F_IMPASSABLE | F_NO_SHOOT, height: 20 }],
    [0x80, { flags: F_IMPASSABLE | F_NO_SHOOT, height: 20 }], // wall of stone, which conjured barriers stand in for
    [STAIR, { flags: F_SURFACE | F_BRIDGE, height: 4 }],
    [FLOOR, { flags: F_SURFACE }],
    [DOOR_CLOSED, { flags: F_DOOR | F_IMPASSABLE | F_NO_SHOOT, height: 20 }],
    [DOOR_CLOSED + 1, { flags: F_DOOR, height: 20 }],
    [0x0e75, { flags: F_CONTAINER | F_WEARABLE, layer: 21 }], // backpack
    [0x1f03, { flags: F_WEARABLE, layer: 22 }], // robe
    [0x170d, { flags: F_WEARABLE, layer: 3 }], // sandals
    [0x0eed, { flags: F_GENERIC }], // gold
    // The eight reagents, which stack.
    ...[0x0f7a, 0x0f7b, 0x0f84, 0x0f85, 0x0f86, 0x0f88, 0x0f8c, 0x0f8d].map(
      (id): [number, { flags: number }] => [id, { flags: F_GENERIC }],
    ),
    [0x0f52, { flags: F_WEARABLE, layer: 1 }], // dagger
    [0x0efa, { flags: F_WEARABLE, layer: 1 }], // spellbook
    // Spell scrolls, which stack.
    ...Array.from({ length: 64 }, (_, i): [number, { flags: number }] => [
      0x1f2d + i,
      { flags: F_GENERIC },
    ]),
    [0x1517, { flags: F_WEARABLE, layer: 5 }], // shirt
    [0x152e, { flags: F_WEARABLE, layer: 4 }], // pants
    [0x170f, { flags: F_WEARABLE, layer: 3 }], // shoes
  ]);

  const parts: Buffer[] = [];
  for (let i = 0; i < 0x4000; i++) {
    if (i % 32 === 0) parts.push(Buffer.alloc(4));
    const entry = Buffer.alloc(26);
    entry.writeUInt32LE(land.get(i) ?? 0, 0);
    entry.write(LAND_NAMES[i] ?? '', 6, 20, 'latin1');
    parts.push(entry);
  }
  for (let i = 0; i < 0x4000; i++) {
    if (i % 32 === 0) parts.push(Buffer.alloc(4));
    const entry = Buffer.alloc(37);
    const item = items.get(i);
    entry.writeUInt32LE(item?.flags ?? 0, 0);
    entry.write(ITEM_NAMES[i] ?? '', 17, 20, 'latin1');
    entry.writeUInt8(item?.layer ?? 0, 5);
    entry.writeUInt8(item?.height ?? 0, 16);
    parts.push(entry);
  }
  return Buffer.concat(parts);
}

export function buildTerrain(): { land: Buffer; staticIndex: Buffer; statics: Buffer } {
  const blocks = SIZE >> 3;
  const land = Buffer.alloc(blocks * blocks * 196);
  const cell = (x: number, y: number): number =>
    ((x >> 3) * blocks + (y >> 3)) * 196 + 4 + ((y & 7) * 8 + (x & 7)) * 3;
  const setLand = (x: number, y: number, id: number, z: number): void => {
    land.writeUInt16LE(id, cell(x, y));
    land.writeInt8(z, cell(x, y) + 2);
  };

  for (let x = 0; x < SIZE; x++) for (let y = 0; y < SIZE; y++) setLand(x, y, GRASS, 0);
  setLand(20, 10, WATER, 0);
  for (const [x, y] of [
    [30, 10],
    [31, 10],
    [30, 11],
    [31, 11],
  ] as const)
    setLand(x, y, GRASS, 20);
  setLand(41, 10, GRASS, 4);
  setLand(41, 11, GRASS, 4);

  const placed = [
    { x: 12, y: 10, id: WALL, z: 0 },
    { x: 10, y: 12, id: STAIR, z: 0 },
    // A wall nine tiles long, running north to south.
    ...Array.from({ length: 9 }, (_, i) => ({ x: 20, y: 30 + i, id: WALL, z: 0 })),
  ];
  const staticIndex = Buffer.alloc(blocks * blocks * 12);
  for (let block = 0; block < blocks * blocks; block++) staticIndex.writeInt32LE(-1, block * 12);
  const blockOf = (item: { x: number; y: number }): number =>
    (item.x >> 3) * blocks + (item.y >> 3);
  const entries: Buffer[] = [];
  let offset = 0;
  // A block's statics are stored together, so write them block by block.
  for (const block of new Set(placed.map(blockOf))) {
    const inBlock = placed.filter((item) => blockOf(item) === block);
    for (const item of inBlock) {
      const entry = Buffer.alloc(7);
      entry.writeUInt16LE(item.id, 0);
      entry.writeUInt8(item.x & 7, 2);
      entry.writeUInt8(item.y & 7, 3);
      entry.writeInt8(item.z, 4);
      entries.push(entry);
    }
    staticIndex.writeInt32LE(offset, block * 12);
    staticIndex.writeInt32LE(inBlock.length * 7, block * 12 + 4);
    offset += inBlock.length * 7;
  }
  return { land, staticIndex, statics: Buffer.concat(entries) };
}

/**
 * multi.idx and multi.mul holding one house, number TEST_HOUSE: a 5x5 floor
 * walled all round except a doorway in the middle of the south side, with a
 * door in the doorway and a sign outside.
 *
 *   W W W W W      y = -2
 *   W . . . W
 *   W . . . W           (centre is the middle tile)
 *   W . . . W
 *   W W D W W      y = +2     sign at (2, 3)
 */
export function buildMultiFiles(): { index: Buffer; data: Buffer } {
  const parts: [itemId: number, x: number, y: number, z: number, flags: number][] = [
    [1, 0, 0, 0, 0],
  ];
  for (let x = -2; x <= 2; x++) {
    for (let y = -2; y <= 2; y++) {
      parts.push([FLOOR, x, y, 0, 1]);
      const edge = Math.abs(x) === 2 || Math.abs(y) === 2;
      if (edge && !(x === 0 && y === 2)) parts.push([WALL, x, y, 0, 1]);
    }
  }
  parts.push([DOOR_CLOSED, 0, 2, 0, 0], [SIGN, 2, 3, 0, 0]);

  const data = Buffer.alloc(parts.length * 16);
  parts.forEach(([itemId, x, y, z, flags], i) => {
    data.writeUInt16LE(itemId, i * 16);
    data.writeInt16LE(x, i * 16 + 2);
    data.writeInt16LE(y, i * 16 + 4);
    data.writeInt16LE(z, i * 16 + 6);
    data.writeUInt32LE(flags, i * 16 + 8);
  });
  const index = Buffer.alloc((TEST_HOUSE + 1) * 12);
  for (let i = 0; i <= TEST_HOUSE; i++) index.writeInt32LE(-1, i * 12);
  index.writeInt32LE(0, TEST_HOUSE * 12);
  index.writeInt32LE(data.length, TEST_HOUSE * 12 + 4);
  return { index, data };
}

export function testTerrain(): { tiles: TileMatrix; data: TileData } {
  const { land, staticIndex, statics } = buildTerrain();
  return {
    tiles: new TileMatrix(SIZE, land, staticIndex, statics),
    data: TileData.parse(buildTileData()),
  };
}

/** Writes the test map as client data files and returns the folder. */
/** Names alone of the pictures and fonts windows are laid out by, for a check of what a client folder holds: nothing can be read from them. */
export async function nameWindowFiles(dir: string): Promise<void> {
  for (const name of ['artLegacyMUL.uop', 'gumpartLegacyMUL.uop', 'fonts.mul'])
    await writeFile(join(dir, name), '-');
  for (const font of ['', '1', '2']) await writeFile(join(dir, `unifont${font}.mul`), '-');
}

export async function writeClientData(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'uojs-uodata-'));
  const { land, staticIndex, statics } = buildTerrain();
  await writeFile(join(dir, 'tiledata.mul'), buildTileData());
  await writeFile(join(dir, 'map0.mul'), land);
  await writeFile(join(dir, 'staidx0.mul'), staticIndex);
  await writeFile(join(dir, 'statics0.mul'), statics);
  // Mini-map colours: one 15-bit colour per land tile and per item graphic. Grass is green, water blue.
  const radar = Buffer.alloc(0x8000 * 2);
  radar.writeUInt16LE(0x0260, GRASS * 2);
  radar.writeUInt16LE(0x001f, WATER * 2);
  await writeFile(join(dir, 'radarcol.mul'), radar);
  const multis = buildMultiFiles();
  await writeFile(join(dir, 'multi.idx'), multis.index);
  await writeFile(join(dir, 'multi.mul'), multis.data);
  return dir;
}
