import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import type { StaticTile } from './tile-matrix.ts';
import { uopHash } from './uop.ts';

/** One piece of a multi, placed relative to the multi's centre. */
export interface MultiPart {
  itemId: number;
  x: number;
  y: number;
  z: number;
}

export interface MultiDefinition {
  id: number;
  /** The fixed structure: walls, floors, roofs, stairs. */
  structure: readonly MultiPart[];
  /**
   * The pieces the client data marks as not part of the fixed structure. In
   * houses these are the doors and the sign, which the server creates as
   * items. ServUO lists the same positions by hand in a class per house; the
   * client's own data already has them.
   */
  fittings: readonly MultiPart[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  /** Structure pieces by "x,y" offset, for collision. */
  at: ReadonlyMap<string, readonly StaticTile[]>;
}

const INDEX_ENTRY = 12;
/** Marks the centre of a multi; never drawn or created. */
const CENTRE_MARKER = 1;
const UOP_MAGIC = 0x0050594d; // "MYP\0"
const UOP_ENTRY = 34;
/** How many multis are looked for in a MultiCollection.uop: as many as a multi.idx of the same clients holds. */
const UOP_MULTIS = 0x2200;

/**
 * Multis (houses, boats, and other structures made of many pieces) from the
 * client's multi.idx and multi.mul. Each piece is 16 bytes in clients from
 * 7.0.9.0 and 12 before; the size is worked out from the file.
 */
export class MultiData {
  private readonly cache = new Map<number, MultiDefinition | undefined>();

  private readonly index: Buffer;
  private readonly data: Buffer;
  private readonly partSize: number;

  private constructor(index: Buffer, data: Buffer, partSize: number) {
    this.index = index;
    this.data = data;
    this.partSize = partSize;
  }

  static load(indexPath: string, dataPath: string): MultiData {
    return MultiData.parse(readFileSync(indexPath), readFileSync(dataPath));
  }

  /**
   * Multis from MultiCollection.uop, which later clients carry in place of
   * multi.idx and multi.mul (and read in preference to them where both are
   * there). Each multi is an entry of its own, "build/multicollection/
   * 000024.bin", most of them deflated: a number, how many pieces, and for
   * each its graphic, its offsets and height, a flag word and a count of
   * words of the client's that follow it. Its lowest bit is set for one of
   * its fittings (1, or 257 for a ship's ropes), as a zero word is in
   * multi.mul; clear (0, or 256), it is a piece of the fixed structure. They are read into the
   * same layout as multi.mul's, so that everything after reads one thing.
   */
  static loadUop(path: string): MultiData {
    return MultiData.parseUop(readFileSync(path));
  }

  static parseUop(file: Buffer): MultiData {
    if (file.readUInt32LE(0) !== UOP_MAGIC)
      throw new Error('MultiCollection.uop is not a UOP file');
    const entries = new Map<
      bigint,
      { offset: number; header: number; size: number; packed: boolean }
    >();
    let next = Number(file.readBigInt64LE(12));
    while (next !== 0) {
      const count = file.readUInt32LE(next);
      const after = Number(file.readBigInt64LE(next + 4));
      for (let i = 0; i < count; i++) {
        const at = next + 12 + i * UOP_ENTRY;
        const offset = Number(file.readBigInt64LE(at));
        if (offset === 0) continue;
        entries.set(file.readBigUInt64LE(at + 20), {
          offset,
          header: file.readUInt32LE(at + 8),
          size: file.readUInt32LE(at + 12),
          packed: file.readUInt16LE(at + 32) === 1,
        });
      }
      next = after;
    }
    const pieces: Buffer[] = [];
    const index = Buffer.alloc(UOP_MULTIS * INDEX_ENTRY);
    let length = 0;
    for (let id = 0; id < UOP_MULTIS; id++) {
      index.writeInt32LE(-1, id * INDEX_ENTRY);
      const entry = entries.get(
        uopHash(`build/multicollection/${String(id).padStart(6, '0')}.bin`),
      );
      if (!entry) continue;
      const raw = file.subarray(
        entry.offset + entry.header,
        entry.offset + entry.header + entry.size,
      );
      const body = entry.packed ? inflateSync(raw) : raw;
      const count = body.readInt32LE(4);
      const out = Buffer.alloc(count * 16);
      let p = 8;
      for (let i = 0; i < count && p + 14 <= body.length; i++) {
        const flags = body.readUInt16LE(p + 8);
        out.writeUInt16LE(body.readUInt16LE(p), i * 16);
        out.writeInt16LE(body.readInt16LE(p + 2), i * 16 + 2);
        out.writeInt16LE(body.readInt16LE(p + 4), i * 16 + 4);
        out.writeInt16LE(body.readInt16LE(p + 6), i * 16 + 6);
        // multi.mul's word: not zero for the structure, zero for a fitting.
        out.writeUInt32LE((flags & 1) === 0 ? 1 : 0, i * 16 + 8);
        p += 14 + body.readUInt32LE(p + 10) * 4;
      }
      index.writeInt32LE(length, id * INDEX_ENTRY);
      index.writeInt32LE(out.length, id * INDEX_ENTRY + 4);
      pieces.push(out);
      length += out.length;
    }
    return new MultiData(index, Buffer.concat(pieces), 16);
  }

  static parse(index: Buffer, data: Buffer): MultiData {
    // Every multi's length divides by the piece size; only one of the two sizes fits them all.
    let fits16 = true;
    let fits12 = true;
    for (let at = 0; at + INDEX_ENTRY <= index.length; at += INDEX_ENTRY) {
      const length = index.readInt32LE(at + 4);
      if (index.readInt32LE(at) < 0 || length <= 0) continue;
      if (length % 16 !== 0) fits16 = false;
      if (length % 12 !== 0) fits12 = false;
    }
    if (!fits16 && !fits12) throw new Error('multi.mul has an unrecognised layout');
    return new MultiData(index, data, fits16 ? 16 : 12);
  }

  get(id: number): MultiDefinition | undefined {
    if (!this.cache.has(id)) this.cache.set(id, this.read(id));
    return this.cache.get(id);
  }

  private read(id: number): MultiDefinition | undefined {
    const entry = id * INDEX_ENTRY;
    if (id < 0 || entry + INDEX_ENTRY > this.index.length) return undefined;
    const offset = this.index.readInt32LE(entry);
    const length = this.index.readInt32LE(entry + 4);
    if (offset < 0 || length <= 0 || offset + length > this.data.length) return undefined;

    const structure: MultiPart[] = [];
    const fittings: MultiPart[] = [];
    const at = new Map<string, StaticTile[]>();
    for (let p = offset; p + this.partSize <= offset + length; p += this.partSize) {
      const part = {
        itemId: this.data.readUInt16LE(p),
        x: this.data.readInt16LE(p + 2),
        y: this.data.readInt16LE(p + 4),
        z: this.data.readInt16LE(p + 6),
      };
      if (this.data.readUInt32LE(p + 8) === 0) {
        if (part.itemId !== CENTRE_MARKER) fittings.push(part);
        continue;
      }
      structure.push(part);
      const key = `${part.x},${part.y}`;
      let tiles = at.get(key);
      if (!tiles) at.set(key, (tiles = []));
      tiles.push({ id: part.itemId, z: part.z });
    }
    if (structure.length === 0) return undefined;

    const xs = structure.map((part) => part.x);
    const ys = structure.map((part) => part.y);
    return {
      id,
      structure,
      fittings,
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minY: Math.min(...ys),
      maxY: Math.max(...ys),
      at,
    };
  }
}
