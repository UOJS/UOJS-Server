import { readFileSync } from 'node:fs';

export const TileFlag = {
  /** A wall: what a dart board or a picture hangs on. */
  wall: 0x10,
  impassable: 0x40,
  wet: 0x80,
  surface: 0x200,
  bridge: 0x400,
  /** Windows and walls: what a line of sight cannot pass. */
  window: 0x1000,
  noShoot: 0x2000,
  /** A door: what ghosts and the staff's grey body walk through. */
  door: 0x20000000,
  /** Stygian Abyss's: a tile a gargoyle in the air may cross, where nobody could stand (a flight path). */
  hoverOver: 0x02000000,
} as const;

const LAND_COUNT = 0x4000;
const GROUP = 32;
const NAME = 20;

/**
 * Tile properties from the client's tiledata.mul: flags for the 0x4000 land
 * tiles, and flags and heights for item (static) graphics.
 *
 * Clients from 7.0.9.0 store 64-bit flags; older ones 32-bit. Only the low 32
 * bits are used either way.
 */
export class TileData {
  readonly landFlags: Uint32Array;
  readonly itemFlags: Uint32Array;
  readonly itemHeights: Uint8Array;
  /** For wearable items this is the layer they are worn on. */
  readonly itemQualities: Uint8Array;
  /** Weight in stones as listed; 0 and 255 both mean "not said" (see weight.ts). */
  readonly itemWeights: Uint8Array;
  /** What the client calls each item graphic; many are blank. */
  readonly itemNames: readonly string[];
  /** What the client calls each kind of ground ("grass", "dirt"); many are blank. */
  readonly landNames: readonly string[];

  private constructor(
    landFlags: Uint32Array,
    itemFlags: Uint32Array,
    itemHeights: Uint8Array,
    itemQualities: Uint8Array,
    itemWeights: Uint8Array = new Uint8Array(itemFlags.length),
    itemNames: readonly string[] = [],
    landNames: readonly string[] = [],
  ) {
    this.landFlags = landFlags;
    this.itemFlags = itemFlags;
    this.itemHeights = itemHeights;
    this.itemQualities = itemQualities;
    this.itemWeights = itemWeights;
    this.itemNames = itemNames;
    this.landNames = landNames;
  }

  static load(path: string): TileData {
    return TileData.parse(readFileSync(path));
  }

  static parse(file: Buffer): TileData {
    const layout = [8, 4]
      .map((flagSize) => {
        const landSize = (LAND_COUNT / GROUP) * (4 + GROUP * (flagSize + 2 + NAME));
        const itemGroupSize = 4 + GROUP * (flagSize + 13 + NAME);
        return { flagSize, landSize, itemGroups: (file.length - landSize) / itemGroupSize };
      })
      .find((l) => l.itemGroups > 0 && Number.isInteger(l.itemGroups));
    if (!layout) throw new Error(`tiledata.mul has an unrecognised size (${file.length} bytes)`);
    const { flagSize, itemGroups } = layout;

    let pos = 0;
    const landFlags = new Uint32Array(LAND_COUNT);
    const landNames = new Array<string>(LAND_COUNT);
    for (let i = 0; i < LAND_COUNT; i++) {
      if (i % GROUP === 0) pos += 4;
      landFlags[i] = file.readUInt32LE(pos);
      const name = file.subarray(pos + flagSize + 2, pos + flagSize + 2 + NAME);
      const end = name.indexOf(0);
      landNames[i] = name.toString('latin1', 0, end < 0 ? NAME : end).trim();
      pos += flagSize + 2 + NAME;
    }

    const itemCount = itemGroups * GROUP;
    const itemFlags = new Uint32Array(itemCount);
    const itemHeights = new Uint8Array(itemCount);
    const itemQualities = new Uint8Array(itemCount);
    const itemWeights = new Uint8Array(itemCount);
    const itemNames = new Array<string>(itemCount);
    for (let i = 0; i < itemCount; i++) {
      if (i % GROUP === 0) pos += 4;
      itemFlags[i] = file.readUInt32LE(pos);
      itemWeights[i] = file.readUInt8(pos + flagSize);
      itemQualities[i] = file.readUInt8(pos + flagSize + 1);
      itemHeights[i] = file.readUInt8(pos + flagSize + 12);
      const name = file.subarray(pos + flagSize + 13, pos + flagSize + 13 + NAME);
      const end = name.indexOf(0);
      itemNames[i] = name.toString('latin1', 0, end < 0 ? NAME : end).trim();
      pos += flagSize + 13 + NAME;
    }
    return new TileData(
      landFlags,
      itemFlags,
      itemHeights,
      itemQualities,
      itemWeights,
      itemNames,
      landNames,
    );
  }

  landFlag(id: number): number {
    return this.landFlags[id & (LAND_COUNT - 1)] ?? 0;
  }

  /** The client's name for a kind of ground, or '' if it has none. */
  landName(id: number): string {
    return this.landNames[id & (LAND_COUNT - 1)] ?? '';
  }

  itemFlag(id: number): number {
    return this.itemFlags[id] ?? 0;
  }

  itemQuality(id: number): number {
    return this.itemQualities[id] ?? 0;
  }

  itemWeight(id: number): number {
    return this.itemWeights[id] ?? 0;
  }

  /** The client's name for an item graphic, or '' if it has none. */
  itemName(id: number): string {
    return this.itemNames[id] ?? '';
  }

  itemHeight(id: number): number {
    return this.itemHeights[id] ?? 0;
  }

  /** Height a mobile stands at on this item: bridges (stairs) count as half. */
  itemCalcHeight(id: number): number {
    const height = this.itemHeight(id);
    return (this.itemFlag(id) & TileFlag.bridge) !== 0 ? height >> 1 : height;
  }
}
