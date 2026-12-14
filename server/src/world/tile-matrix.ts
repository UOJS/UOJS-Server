import { closeSync, fstatSync, openSync, readSync } from 'node:fs';

export interface StaticTile {
  id: number;
  z: number;
}

/**
 * A map's patch files (ServUO's TileMatrixPatch): blocks that replace the
 * map's own, as clients from Third Dawn until 6.0.0.0 had them. Each `list`
 * is block numbers, four bytes apiece, in the order their blocks are stored.
 */
export interface MapPatchFiles {
  /** mapdifl{n}.mul and mapdif{n}.mul: whole land blocks, one after another. */
  land?: { list: Buffer; data: Buffer };
  /** stadifl{n}.mul, stadifi{n}.mul and stadif{n}.mul: an index entry per listed block, and the statics they point to. */
  statics?: { list: Buffer; index: Buffer; data: Buffer };
}

/**
 * Where some of a map's bytes are: held whole in memory, or left in the
 * client's file and read from it a piece at a time. A map's files are some
 * hundreds of megabytes of which a shard reads a few in a hundred (the blocks
 * its spawners stand on and its players cross), so they are left in the
 * file: the operating system keeps one copy of what is read, for every shard
 * on the machine that reads the same files.
 */
export interface MapBytes {
  readonly length: number;
  /** Where they are, to be opened again by another thread (`openTiles`). */
  readonly source: BytesSource;
  /** Copies `length` bytes that start at `offset` into `into`, from `at` on. */
  copy(into: Buffer, at: number, offset: number, length: number): void;
  /** Lets go of the file, if there is one. */
  close(): void;
}

/** Where a map's bytes are, in a form that can be sent to another thread: in memory, in a file, or in pieces of one. */
export type BytesSource =
  { held: Uint8Array } | { path: string; pieces?: readonly { offset: number; length: number }[] };

/** All a map's terrain is read from (`TileMatrix.sources`). */
export interface MapSources {
  height: number;
  land: BytesSource;
  staticIndex: BytesSource;
  statics: BytesSource;
  patch: MapPatchFiles | undefined;
}

/** Bytes held in memory. */
export function heldBytes(buffer: Buffer): MapBytes {
  return {
    length: buffer.length,
    source: { held: buffer },
    copy: (into, at, offset, length) => void buffer.copy(into, at, offset, offset + length),
    close: () => undefined,
  };
}

function readInto(fd: number, into: Buffer, at: number, position: number, length: number): void {
  let done = 0;
  while (done < length) {
    const n = readSync(fd, into, at + done, length - done, position + done);
    if (n === 0) throw new Error('unexpected end of a map file');
    done += n;
  }
}

/** The bytes of a file, read from it as they are asked for. */
export function fileBytes(path: string): MapBytes {
  let fd: number | undefined = openSync(path, 'r');
  const { size } = fstatSync(fd);
  return {
    length: size,
    source: { path },
    copy(into, at, offset, length) {
      if (fd === undefined) throw new Error(`${path} was closed`);
      readInto(fd, into, at, offset, length);
    },
    close() {
      if (fd !== undefined) closeSync(fd);
      fd = undefined;
    },
  };
}

/**
 * The bytes of one file that lies in pieces inside another (a map inside its
 * UOP container: each piece a run of land blocks, not packed), read from it
 * as they are asked for. `pieces` are where each piece starts in the file and
 * how long it is, in the order they join.
 */
export function piecedBytes(
  path: string,
  pieces: readonly { offset: number; length: number }[],
): MapBytes {
  let fd: number | undefined = openSync(path, 'r');
  // Where each piece starts in the whole.
  const starts: number[] = [];
  let total = 0;
  for (const piece of pieces) {
    starts.push(total);
    total += piece.length;
  }
  const even = pieces.every(
    (piece, i) => i === pieces.length - 1 || piece.length === pieces[0]?.length,
  );
  const first = pieces[0]?.length ?? 1;
  const pieceAt = (offset: number): number => {
    if (even) return Math.min(pieces.length - 1, Math.floor(offset / first));
    let low = 0;
    let high = pieces.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if ((starts[mid] as number) <= offset) low = mid;
      else high = mid - 1;
    }
    return low;
  };
  return {
    length: total,
    source: { path, pieces },
    copy(into, at, offset, length) {
      if (fd === undefined) throw new Error(`${path} was closed`);
      while (length > 0) {
        const i = pieceAt(offset);
        const piece = pieces[i];
        if (!piece) throw new Error('unexpected end of a map file');
        const within = offset - (starts[i] as number);
        const some = Math.min(length, piece.length - within);
        if (some <= 0) throw new Error('unexpected end of a map file');
        readInto(fd, into, at, piece.offset + within, some);
        at += some;
        offset += some;
        length -= some;
      }
    },
    close() {
      if (fd !== undefined) closeSync(fd);
      fd = undefined;
    },
  };
}

const BLOCK_SIZE = 196; // 4-byte header + 64 cells of (id u16, z i8)
const INDEX_ENTRY = 12; // offset i32, length i32, extra i32
const STATIC_ENTRY = 7; // id u16, x u8, y u8, z i8, hue u16
const NO_STATICS: readonly StaticTile[] = [];
const NO_BYTES = Buffer.alloc(0);
/** How many blocks of a map are kept at hand, of each kind: a block asked for again is not read again. */
const KEPT_BLOCKS = 8192;
/** How many of those places a block may be kept in. */
const WAYS = 4;
/** More statics in one block than any map has: an index entry that says more is taken for a broken one. */
const MOST_STATICS_BYTES = 1 << 20;

/** A byte as a signed number: a height. Bytes are read by index here, not by Buffer's own readers, which check every call: these are asked at every step anyone takes. */
const signed = (byte: number): number => (byte << 24) >> 24;

const asBytes = (from: Buffer | MapBytes): MapBytes =>
  Buffer.isBuffer(from) ? heldBytes(from) : from;

/**
 * Which blocks of a map are at hand, and at which place. A block may be at any of four places,
 * told by its column and row; where all four are taken it puts out the one asked for longest ago.
 * With one place each, two players walking in parts of the map that share their places put each
 * other's blocks out at every step: played back, 500 players' steps read the files eight times as
 * often as with these.
 */
class KeptBlocks {
  /** How many places there are, at the most `KEPT_BLOCKS`. */
  readonly places: number;
  /** The block at each place: -1 for none. */
  private readonly block: Int32Array;
  /** When the block at each place was last asked for, by `clock`. */
  private readonly asked: Float64Array;
  private clock = 0;
  private readonly rowBits: number;
  private readonly rowMask: number;
  private readonly columnMask: number;
  /** The last block asked for, and its place: most often it is asked for again. */
  private lastBlock = -1;
  private lastPlace = 0;

  constructor(blocks: number) {
    // As many places as the map has blocks, up to the most kept. Which four a block has is told half by its row and half
    // by its column, so that a square of blocks that many in all fits without one putting another out: what stands about
    // a player, and all a creature walks.
    let bits = 0;
    while (WAYS << bits < blocks && WAYS << bits < KEPT_BLOCKS) bits++;
    this.places = WAYS << bits;
    this.rowBits = bits >> 1;
    this.rowMask = (1 << this.rowBits) - 1;
    this.columnMask = (1 << (bits - this.rowBits)) - 1;
    this.block = new Int32Array(this.places).fill(-1);
    this.asked = new Float64Array(this.places);
  }

  /** The place a block is at, or -1 if it is not at hand. */
  find(block: number, column: number, row: number): number {
    if (block === this.lastBlock) return this.lastPlace;
    const first = this.firstOf(column, row);
    for (let place = first; place < first + WAYS; place++)
      if (this.block[place] === block) {
        this.asked[place] = ++this.clock;
        this.lastBlock = block;
        this.lastPlace = place;
        return place;
      }
    return -1;
  }

  /** Empties a place for a block to be read into; it is not at hand until `keep` says it was read. */
  makeRoom(column: number, row: number): number {
    const first = this.firstOf(column, row);
    let oldest = first;
    for (let place = first; place < first + WAYS; place++) {
      if (this.block[place] === -1) {
        oldest = place;
        break;
      }
      if ((this.asked[place] as number) < (this.asked[oldest] as number)) oldest = place;
    }
    if (this.block[oldest] === this.lastBlock) this.lastBlock = -1;
    this.block[oldest] = -1;
    return oldest;
  }

  keep(block: number, place: number): void {
    this.block[place] = block;
    this.asked[place] = ++this.clock;
    this.lastBlock = block;
    this.lastPlace = place;
  }

  private firstOf(column: number, row: number): number {
    return (((column & this.columnMask) << this.rowBits) | (row & this.rowMask)) * WAYS;
  }
}

/**
 * Terrain of one map: land tiles from map{n}.mul and static items from
 * staidx{n}.mul / statics{n}.mul. Blocks are 8x8 tiles, stored column by column.
 *
 * The files are read a block at a time as tiles are asked about, and the
 * last few thousand blocks asked about are kept: a block is 196 bytes of
 * land, and a few hundred of statics where it has any. Each kind is kept in a
 * table of fixed size (`KeptBlocks`), so a block may put another out, and is
 * read again if it is asked for again.
 *
 * Patch files, where the client folder has them, are laid over it as it is
 * made, as ServUO does: a patched land block is the patch's in place of the
 * map's own, and a patched block of statics is read from the patch
 * in place of the map's. A block listed twice is as its last listing has it.
 */
export class TileMatrix {
  readonly width: number;
  /**
   * How many blocks the patch files list, land and statics: what the client is
   * told (0xBF 0x18), so that it lays the same ones over its own files.
   */
  readonly patches: { readonly land: number; readonly statics: number };
  private readonly blockHeight: number;
  private readonly land: MapBytes;
  /** Patched land blocks: block number to where its 196 bytes start in the patch's data. */
  private readonly patchedLand: Map<number, number> | undefined;
  private readonly patchLand: Buffer | undefined;
  /** Patched blocks of statics: block number to its entry in the patch's index. */
  private readonly patchedStatics: Map<number, number> | undefined;
  private readonly patchIndex: Buffer | undefined;
  private readonly patchStatics: Buffer | undefined;

  readonly height: number;
  private readonly staticIndex: MapBytes;
  private readonly statics: MapBytes;

  /** The land blocks at hand, and their bytes one after another by place. */
  private readonly landKept: KeptBlocks;
  private landBytes: Buffer | undefined;
  /** The blocks of statics at hand, and each one's statics by place (empty where it has none). */
  private readonly staticsKept: KeptBlocks;
  private readonly staticsBytes: Buffer[];
  private readonly entry = Buffer.alloc(INDEX_ENTRY);
  private readonly patch: MapPatchFiles | undefined;

  constructor(
    height: number,
    land: Buffer | MapBytes,
    staticIndex: Buffer | MapBytes,
    statics: Buffer | MapBytes,
    patch?: MapPatchFiles,
  ) {
    this.height = height;
    this.land = asBytes(land);
    this.staticIndex = asBytes(staticIndex);
    this.statics = asBytes(statics);
    this.blockHeight = height >> 3;
    this.width = Math.floor(this.land.length / BLOCK_SIZE / this.blockHeight) << 3;
    const blocks = (this.width >> 3) * this.blockHeight;

    this.landKept = new KeptBlocks(blocks);
    this.staticsKept = new KeptBlocks(blocks);
    this.staticsBytes = new Array<Buffer>(this.staticsKept.places).fill(NO_BYTES);
    this.patch = patch;

    let landCount = 0;
    if (patch?.land && patch.land.list.length >= 4) {
      const { list, data } = patch.land;
      landCount = list.length >> 2;
      this.patchedLand = new Map();
      for (let i = 0; i < landCount && (i + 1) * BLOCK_SIZE <= data.length; i++) {
        const block = list.readInt32LE(i * 4);
        if (block >= 0 && block < blocks) this.patchedLand.set(block, i * BLOCK_SIZE);
      }
      this.patchLand = data;
    }

    let staticCount = 0;
    if (patch?.statics && patch.statics.list.length >= 4) {
      const { list, index, data } = patch.statics;
      staticCount = list.length >> 2;
      this.patchedStatics = new Map();
      for (let i = 0; i < staticCount && (i + 1) * INDEX_ENTRY <= index.length; i++) {
        const block = list.readInt32LE(i * 4);
        if (block >= 0 && block < blocks) this.patchedStatics.set(block, i);
      }
      this.patchIndex = index;
      this.patchStatics = data;
    }
    this.patches = { land: landCount, statics: staticCount };
  }

  private from: MapSources | undefined;

  /** What it is read from, for another thread to open for itself: the same object each time, so that it is sent but once. */
  sources(): MapSources {
    return (this.from ??= {
      height: this.height,
      land: this.land.source,
      staticIndex: this.staticIndex.source,
      statics: this.statics.source,
      patch: this.patch,
    });
  }

  /** Lets go of the map's files. Nothing may be asked of it after. */
  close(): void {
    this.land.close();
    this.staticIndex.close();
    this.statics.close();
  }

  /**
   * This map with all of its files read into memory: for work that asks about every tile at once
   * (the panel's picture of the whole map), which would otherwise read the files a block at a
   * time. It is its maker's to let go of when done.
   */
  whole(): TileMatrix {
    const all = (from: MapBytes): Buffer => {
      const bytes = Buffer.allocUnsafe(from.length);
      from.copy(bytes, 0, 0, from.length);
      return bytes;
    };
    return new TileMatrix(
      this.height,
      all(this.land),
      all(this.staticIndex),
      all(this.statics),
      this.patch,
    );
  }

  contains(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  /** Where a tile's three bytes of land are in `landBytes`, its block read first if it is not at hand. */
  private cell(x: number, y: number): number {
    const column = x >> 3;
    const row = y >> 3;
    const block = column * this.blockHeight + row;
    let place = this.landKept.find(block, column, row);
    if (place < 0) {
      const bytes = (this.landBytes ??= Buffer.alloc(this.landKept.places * BLOCK_SIZE));
      // No longer what it held, and not yet what it will: a read that fails leaves the place empty.
      place = this.landKept.makeRoom(column, row);
      const patched = this.patchedLand?.get(block);
      if (patched !== undefined)
        (this.patchLand as Buffer).copy(bytes, place * BLOCK_SIZE, patched, patched + BLOCK_SIZE);
      else this.land.copy(bytes, place * BLOCK_SIZE, block * BLOCK_SIZE, BLOCK_SIZE);
      this.landKept.keep(block, place);
    }
    return place * BLOCK_SIZE + 4 + ((y & 7) * 8 + (x & 7)) * 3;
  }

  landId(x: number, y: number): number {
    if (!this.contains(x, y)) return 0;
    const at = this.cell(x, y);
    const bytes = this.landBytes as Buffer;
    return (bytes[at] as number) | ((bytes[at + 1] as number) << 8);
  }

  landZ(x: number, y: number): number {
    if (!this.contains(x, y)) return 0;
    const at = this.cell(x, y);
    return signed((this.landBytes as Buffer)[at + 2] as number);
  }

  /** A block's statics, seven bytes apiece: read if they are not at hand. Empty where it has none. */
  private blockStatics(column: number, row: number): Buffer {
    const block = column * this.blockHeight + row;
    const kept = this.staticsKept.find(block, column, row);
    if (kept >= 0) return this.staticsBytes[kept] as Buffer;
    const place = this.staticsKept.makeRoom(column, row);
    let found: Buffer = NO_BYTES;
    // A patched block is the patch's alone, even where the patch leaves it empty.
    const patched = this.patchedStatics?.get(block);
    if (patched !== undefined) {
      const index = this.patchIndex as Buffer;
      const data = this.patchStatics as Buffer;
      const entry = patched * INDEX_ENTRY;
      if (entry + INDEX_ENTRY <= index.length) {
        const offset = index.readInt32LE(entry);
        const length = index.readInt32LE(entry + 4);
        if (offset >= 0 && length > 0 && offset + length <= data.length)
          found = data.subarray(offset, offset + length);
      }
    } else {
      const entry = block * INDEX_ENTRY;
      if (entry + INDEX_ENTRY <= this.staticIndex.length) {
        this.staticIndex.copy(this.entry, 0, entry, INDEX_ENTRY);
        const offset = this.entry.readInt32LE(0);
        const length = this.entry.readInt32LE(4);
        if (
          offset >= 0 &&
          length > 0 &&
          length <= MOST_STATICS_BYTES &&
          offset + length <= this.statics.length
        ) {
          // Bytes of its own, not a slice of Node's shared 64 KB pool: a kept block of a few hundred bytes would keep
          // its whole slab alive, and the blocks kept come to share few slabs as players reach new ground, so the cache
          // held up to 64 KB for each (115 MB after 16 minutes with 500 players spread over the world).
          found = Buffer.allocUnsafeSlow(length);
          this.statics.copy(found, 0, offset, length);
        }
      }
    }
    this.staticsBytes[place] = found;
    this.staticsKept.keep(block, place);
    return found;
  }

  /**
   * Every static in an area, from `x0, y0` to short of `x1, y1`, each told once with its tile: read
   * a block at a time, for work that looks over a whole stretch of the map (far quicker than
   * asking of it tile by tile).
   */
  eachStatic(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    each: (x: number, y: number, id: number, z: number) => void,
  ): void {
    const left = Math.max(0, x0);
    const top = Math.max(0, y0);
    const right = Math.min(this.width, x1);
    const bottom = Math.min(this.height, y1);
    for (let column = left >> 3; column << 3 < right; column++)
      for (let row = top >> 3; row << 3 < bottom; row++) {
        const statics = this.blockStatics(column, row);
        for (let at = 0; at + STATIC_ENTRY <= statics.length; at += STATIC_ENTRY) {
          const x = (column << 3) + statics.readUInt8(at + 2);
          const y = (row << 3) + statics.readUInt8(at + 3);
          if (x < left || y < top || x >= right || y >= bottom) continue;
          each(x, y, statics.readUInt16LE(at), statics.readInt8(at + 4));
        }
      }
  }

  staticsAt(x: number, y: number): readonly StaticTile[] {
    if (!this.contains(x, y)) return NO_STATICS;
    const statics = this.blockStatics(x >> 3, y >> 3);
    if (statics.length === 0) return NO_STATICS;

    const cx = x & 7;
    const cy = y & 7;
    let found: StaticTile[] | undefined;
    for (let at = 0; at + STATIC_ENTRY <= statics.length; at += STATIC_ENTRY) {
      if (statics[at + 2] !== cx || statics[at + 3] !== cy) continue;
      (found ??= []).push({
        id: (statics[at] as number) | ((statics[at + 1] as number) << 8),
        z: signed(statics[at + 4] as number),
      });
    }
    return found ?? NO_STATICS;
  }
}

/** A buffer sent from another thread comes as plain bytes. */
const asBuffer = (bytes: Uint8Array): Buffer =>
  Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** A map opened again from what another is read from, with files of its own to let go of (`close`). */
export function openTiles(sources: MapSources): TileMatrix {
  const opened: MapBytes[] = [];
  const open = (source: BytesSource): MapBytes => {
    const bytes =
      'held' in source
        ? heldBytes(asBuffer(source.held))
        : source.pieces
          ? piecedBytes(source.path, source.pieces)
          : fileBytes(source.path);
    opened.push(bytes);
    return bytes;
  };
  const { land, statics } = sources.patch ?? {};
  try {
    return new TileMatrix(
      sources.height,
      open(sources.land),
      open(sources.staticIndex),
      open(sources.statics),
      sources.patch && {
        ...(land ? { land: { list: asBuffer(land.list), data: asBuffer(land.data) } } : {}),
        ...(statics
          ? {
              statics: {
                list: asBuffer(statics.list),
                index: asBuffer(statics.index),
                data: asBuffer(statics.data),
              },
            }
          : {}),
      },
    );
  } catch (error) {
    for (const bytes of opened) bytes.close();
    throw error;
  }
}
