import { deflateSync } from 'node:zlib';
import { PacketWriter } from '@uojs/protocol';

/**
 * The packets of houses built to their owner's design, as ServUO sends them
 * (Multis/HouseFoundation.cs: BeginHouseCustomization, EndHouseCustomization,
 * DesignStateGeneral and DesignStateDetailed) and ClassicUO reads them.
 */

/** One piece of a design, placed from the house's centre. */
export interface DesignPiece {
  id: number;
  x: number;
  y: number;
  z: number;
}

/** 0xBF 0x20: the design tool opens (4) or closes (5) for a house. */
export function houseCustomization(house: number, begin: boolean): Buffer {
  const w = new PacketWriter(0xbf);
  w.u16(0x20)
    .u32(house)
    .u8(begin ? 4 : 5)
    .u16(0)
    .u16(0xffff)
    .u16(0xffff)
    .u8(0xff);
  return w.finish();
}

/** 0xBF 0x1D: which revision of its design a house is at. A client that has another asks for it (0xBF 0x1E). */
export function houseRevision(house: number, revision: number): Buffer {
  const w = new PacketWriter(0xbf);
  w.u16(0x1d)
    .u32(house)
    .u32(revision >>> 0);
  return w.finish();
}

const STAIR_BUFFER = 750;

/**
 * 0xD8: a house's whole design, compressed. Pieces at the five floor heights
 * (0, 7, 27, 47, 67) go in planes, a grid of graphics each: the ground at 0,
 * then the floors and the walls of each storey apart. Anything else, and
 * anything outside a plane's grid, goes in lists of five bytes a piece.
 * `bounds` are the design's own (its foundation and the row of steps south
 * of it); `isFloor` says which graphics have no height.
 */
export function houseDesign(
  house: number,
  revision: number,
  pieces: readonly DesignPiece[],
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  isFloor: (id: number) => boolean,
  response = true,
): Buffer {
  const width = bounds.maxX - bounds.minX + 1;
  const height = bounds.maxY - bounds.minY + 1;
  const planes = Array.from({ length: 9 }, (_, i) =>
    Buffer.alloc(
      i === 0
        ? width * height * 2
        : i < 5
          ? Math.max(0, (width - 1) * (height - 2) * 2)
          : width * (height - 1) * 2,
    ),
  );
  const used = new Array<boolean>(9).fill(false);
  const stairs: number[] = [];
  const asStair = (piece: DesignPiece): void =>
    void stairs.push(
      (piece.id >> 8) & 0xff,
      piece.id & 0xff,
      piece.x & 0xff,
      piece.y & 0xff,
      piece.z & 0xff,
    );
  for (const piece of pieces) {
    let x = piece.x - bounds.minX;
    let y = piece.y - bounds.minY;
    let plane = [0, 7, 27, 47, 67].indexOf(piece.z);
    if (plane < 0) {
      asStair(piece);
      continue;
    }
    let size: number;
    if (plane === 0) size = height;
    else if (isFloor(piece.id)) {
      size = height - 2;
      x -= 1;
      y -= 1;
    } else {
      size = height - 1;
      plane += 4;
    }
    const index = (x * size + y) * 2;
    const buffer = planes[plane]!;
    if (x < 0 || y < 0 || y >= size || index + 1 >= 0x400 || index + 1 >= buffer.length) {
      asStair(piece);
      continue;
    }
    used[plane] = true;
    buffer[index] = (piece.id >> 8) & 0xff;
    buffer[index + 1] = piece.id & 0xff;
  }

  const parts: Buffer[] = [];
  let count = 0;
  const header = (first: number, size: number, packed: number): Buffer =>
    Buffer.from([first, size & 0xff, packed & 0xff, ((size >> 4) & 0xf0) | ((packed >> 8) & 0x0f)]);
  for (let i = 0; i < planes.length; i++) {
    if (!used[i]) continue;
    const packed = deflateSync(planes[i]!);
    parts.push(header(0x20 | i, planes[i]!.length, packed.length), packed);
    count++;
  }
  for (let i = 0; i * STAIR_BUFFER * 5 < stairs.length; i++) {
    const raw = Buffer.from(stairs.slice(i * STAIR_BUFFER * 5, (i + 1) * STAIR_BUFFER * 5));
    const packed = deflateSync(raw);
    parts.push(header(9 + i, raw.length, packed.length), packed);
    count++;
  }
  const body = Buffer.concat(parts);
  const w = new PacketWriter(0xd8);
  w.u8(0x03)
    .u8(response ? 1 : 0)
    .u32(house)
    .u32(revision >>> 0)
    .u16(pieces.length)
    .u16(body.length + 1)
    .u8(count);
  w.bytes(body);
  return w.finish();
}
