import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const MAGIC = 0x0050594d; // "MYP\0"
const ENTRY_SIZE = 34;
const MAX_ENTRIES = 1_000_000;
const MAX_BLOCKS = 65_536;
const MAX_ENTRY_BYTES = 64 * 1024 * 1024;
const MAX_LEGACY_MUL_BYTES = 512 * 1024 * 1024;

type ReadAt = (length: number, position: number) => Buffer;

interface UopEntry {
  offset: number;
  headerLength: number;
  compressedLength: number;
  decompressedLength: number;
  /** How it is packed: 0 not at all, 1 zlib, more for the later clients' other ways. */
  flag: number;
}

const u32 = (value: number): number => value >>> 0;

/** The 64-bit name hash UOP files are keyed by (Bob Jenkins' lookup3 "hashlittle2"). */
export function uopHash(name: string): bigint {
  const s = Buffer.from(name, 'latin1');
  const len = s.length;
  const at = (i: number): number => s[i] ?? 0;
  const word = (i: number): number =>
    u32(at(i) | (at(i + 1) << 8) | (at(i + 2) << 16) | (at(i + 3) << 24));
  const rot = (v: number, k: number): number => u32((v << k) | (v >>> (32 - k)));

  let ebx = u32(len + 0xdeadbeef);
  let edi = ebx;
  let esi = ebx;
  let edx = 0;
  let i = 0;

  for (; i + 12 < len; i += 12) {
    edi = u32(word(i + 4) + edi);
    esi = u32(word(i + 8) + esi);
    edx = u32(word(i) - esi);
    edx = u32(u32(edx + ebx) ^ rot(esi, 4));
    esi = u32(esi + edi);
    edi = u32(u32(edi - edx) ^ rot(edx, 6));
    edx = u32(edx + esi);
    esi = u32(u32(esi - edi) ^ rot(edi, 8));
    edi = u32(edi + edx);
    ebx = u32(u32(edx - esi) ^ rot(esi, 16));
    esi = u32(esi + edi);
    edi = u32(u32(edi - ebx) ^ rot(ebx, 19));
    ebx = u32(ebx + esi);
    esi = u32(u32(esi - edi) ^ rot(edi, 4));
    edi = u32(edi + ebx);
  }

  const rest = len - i;
  if (rest === 0) return (BigInt(esi) << 32n) | 0n;

  if (rest > 8)
    esi = u32(esi + u32(at(i + 8) | (at(i + 9) << 8) | (at(i + 10) << 16) | (at(i + 11) << 24)));
  if (rest > 4)
    edi = u32(edi + u32(at(i + 4) | (at(i + 5) << 8) | (at(i + 6) << 16) | (at(i + 7) << 24)));
  ebx = u32(ebx + u32(at(i) | (at(i + 1) << 8) | (at(i + 2) << 16) | (at(i + 3) << 24)));

  esi = u32(u32(esi ^ edi) - rot(edi, 14));
  const ecx = u32(u32(esi ^ ebx) - rot(esi, 11));
  edi = u32(u32(edi ^ ecx) - rot(ecx, 25));
  esi = u32(u32(esi ^ edi) - rot(edi, 16));
  edx = u32(u32(esi ^ ecx) - rot(esi, 4));
  edi = u32(u32(edi ^ edx) - rot(edx, 14));
  const eax = u32(u32(esi ^ edi) - rot(edi, 24));
  return (BigInt(edi) << 32n) | BigInt(eax);
}

function readExact(fd: number, length: number, position: number): Buffer {
  const buf = Buffer.allocUnsafe(length);
  let done = 0;
  while (done < length) {
    const n = readSync(fd, buf, done, length - done, position + done);
    if (n === 0) throw new Error('unexpected end of UOP file');
    done += n;
  }
  return buf;
}

function readIndex(size: number, read: ReadAt): Map<bigint, UopEntry> {
  if (!Number.isSafeInteger(size) || size < 28) throw new Error('invalid UOP file size');
  const header = read(28, 0);
  if (header.readUInt32LE(0) !== MAGIC) throw new Error('not a UOP file');
  const entries = new Map<bigint, UopEntry>();
  const visited = new Set<number>();
  let indexed = 0;
  let next = Number(header.readBigUInt64LE(12));

  while (next !== 0) {
    if (next < 28 || next > size - 12) throw new Error('UOP block is outside the file');
    if (visited.has(next)) throw new Error('UOP index contains a cycle');
    if (visited.size >= MAX_BLOCKS) throw new Error('UOP index has too many blocks');
    visited.add(next);
    const blockHeader = read(12, next);
    const count = blockHeader.readUInt32LE(0);
    const tableLength = count * ENTRY_SIZE;
    indexed += count;
    if (indexed > MAX_ENTRIES) throw new Error('UOP index has too many entries');
    if (tableLength > size - next - 12) throw new Error('UOP entry table is outside the file');
    const table = read(tableLength, next + 12);
    next = Number(blockHeader.readBigUInt64LE(4));
    for (let i = 0; i < count; i++) {
      const at = i * ENTRY_SIZE;
      const offset = Number(table.readBigUInt64LE(at));
      if (offset === 0) continue;
      const headerLength = table.readUInt32LE(at + 8);
      const compressedLength = table.readUInt32LE(at + 12);
      const decompressedLength = table.readUInt32LE(at + 16);
      if (offset < 28 || offset > size - headerLength - compressedLength)
        throw new Error('UOP entry is outside the file');
      if (compressedLength > MAX_ENTRY_BYTES || decompressedLength > MAX_ENTRY_BYTES)
        throw new Error('UOP entry exceeds the size limit');
      entries.set(table.readBigUInt64LE(at + 20), {
        offset,
        headerLength,
        compressedLength,
        decompressedLength,
        flag: table.readUInt16LE(at + 32),
      });
    }
  }
  return entries;
}

function fileReader(fd: number): ReadAt {
  return (length, position) => readExact(fd, length, position);
}

function readEntry(read: ReadAt, entry: UopEntry, head?: number): Buffer | undefined {
  const { offset, headerLength, compressedLength, decompressedLength, flag } = entry;
  if (flag !== 0 && flag !== 1 && flag !== 3) return undefined;
  const length =
    flag === 0 && head !== undefined ? Math.min(head, compressedLength) : compressedLength;
  const raw = read(length, offset + headerLength);
  if (flag === 0) return raw;
  if (flag === 3)
    return bwtDecompress(inflateSync(raw, { maxOutputLength: MAX_ENTRY_BYTES }), head);
  const data = inflateSync(raw, { maxOutputLength: Math.max(1, decompressedLength) });
  if (data.length !== decompressedLength)
    throw new Error('UOP entry has an incorrect decoded length');
  return head === undefined ? data : data.subarray(0, head);
}

function visitEntries(
  size: number,
  read: ReadAt,
  names: readonly string[],
  each: (index: number, data: Buffer) => void,
  head?: number,
): { unread: number } {
  const index = readIndex(size, read);
  let unread = 0;
  names.forEach((name, i) => {
    const entry = index.get(uopHash(name));
    if (!entry) return;
    const data = readEntry(read, entry, head);
    if (data === undefined) unread++;
    else each(i, data);
  });
  return { unread };
}

/** Visits the named entries in a UOP archive already held in memory. */
export function eachUopBuffer(
  buffer: Buffer,
  names: readonly string[],
  each: (index: number, data: Buffer) => void,
): void {
  visitEntries(
    buffer.length,
    (length, offset) => buffer.subarray(offset, offset + length),
    names,
    each,
  );
}

/**
 * Reads the files a UOP container holds, by their names, one at a time:
 * `each` is handed the index of each name that is there and its data
 * (unpacked where it is packed: by zlib, or by zlib and then the later
 * clients' Burrows-Wheeler transform). With `head`, only so many bytes of
 * each are read, or unpacked. A file packed in a way not known is
 * passed over, and counted in what is returned.
 */
export function eachUopFile(
  path: string,
  names: readonly string[],
  each: (index: number, data: Buffer) => void,
  options: { head?: number } = {},
): { unread: number } {
  const fd = openSync(path, 'r');
  try {
    return visitEntries(fstatSync(fd).size, fileReader(fd), names, each, options.head);
  } finally {
    closeSync(fd);
  }
}

/**
 * A UOP container whose files are read one at a time, by name, in any
 * order: its index is read once, and the file is opened only to read one,
 * so nothing is held open between. For what is read again and again (the
 * pictures the panel draws windows with).
 */
export class UopFile {
  readonly path: string;
  private readonly index: Map<bigint, UopEntry>;

  private constructor(path: string, index: Map<bigint, UopEntry>) {
    this.path = path;
    this.index = index;
  }

  static open(path: string): UopFile {
    const fd = openSync(path, 'r');
    try {
      return new UopFile(path, readIndex(fstatSync(fd).size, fileReader(fd)));
    } finally {
      closeSync(fd);
    }
  }

  has(name: string): boolean {
    return this.index.has(uopHash(name));
  }

  /** The file of a name, unpacked; nothing where there is none, or it is packed in a way not known. */
  read(name: string): Buffer | undefined {
    return this.readStart(name);
  }

  /**
   * The first bytes of the file of a name: read alone where it is not packed,
   * the whole unpacked where it is. For headers (a picture's size).
   */
  readStart(name: string, length?: number): Buffer | undefined {
    const entry = this.index.get(uopHash(name));
    if (!entry) return undefined;
    const fd = openSync(this.path, 'r');
    try {
      return readEntry(fileReader(fd), entry, length);
    } finally {
      closeSync(fd);
    }
  }
}

/**
 * Undoes the packing the later clients' UOP files have after zlib's (their
 * flag 3), as ClassicUO's BwtDecompress does it (BSD-2-Clause): a
 * move-to-front pass over the bytes after a 4-byte header, then the inverse
 * of a Burrows-Wheeler transform whose 256 symbol counts lead the result.
 * Nothing where the counts do not add up. With `limit`, only so many bytes
 * of the result are made (a picture's size is its first 8).
 */
export function bwtDecompress(buffer: Buffer, limit = Number.POSITIVE_INFINITY): Buffer {
  if (buffer.length < 5) return Buffer.alloc(0);
  if (buffer.length > MAX_ENTRY_BYTES) throw new Error('UOP BWT input exceeds the size limit');
  // Move to front: each byte names a place in the list, whose byte comes out and goes to the front.
  const order = Uint8Array.from({ length: 256 }, (_, i) => i);
  const list = Buffer.alloc(buffer.length - 4);
  // The last byte read is never put out, as in the client's.
  for (let at = 4, i = 0; at < buffer.length - 1; at++, i++) {
    const place = buffer[at] as number;
    const value = order[place] as number;
    order.copyWithin(1, 0, place);
    order[0] = value;
    list[i] = value;
  }
  if (list.length < 1024) return Buffer.alloc(0);
  const counts = new Int32Array(768);
  for (let i = 0; i < 256; i++) counts[i] = list.readInt32LE(i * 4);
  let total = 0;
  let nonZero = 0;
  for (let i = 0; i < 256; i++) {
    const count = counts[i]!;
    if (count < 0) throw new Error('UOP BWT symbol count is negative');
    total += count;
    if (count > 0) nonZero++;
  }
  if (total <= 0) return Buffer.alloc(0);
  if (total > list.length - 1025) throw new Error('UOP BWT symbol counts exceed the input');
  // The symbols by how often they come, the most first (the lowest first among equals).
  const byCount: number[] = [];
  const left = Array.from(counts.subarray(0, 256));
  for (let i = 0; i < 256; i++) {
    let best = 0;
    let index = 0;
    for (let j = 0; j < 256; j++)
      if ((left[j] as number) > best) {
        best = left[j] as number;
        index = j;
      }
    if (best === 0) break;
    byCount.push(index);
    left[index] = 0;
  }
  const symbols = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 0, m = 0; i < nonZero; i++) {
    const symbol = byCount[i] as number;
    symbols[list[m + 1024] as number] = symbol;
    counts[symbol + 256] = m + 1;
    m += counts[symbol] as number;
    counts[symbol + 512] = m;
  }
  const output = Buffer.alloc(Math.min(total, limit));
  let value = symbols[0] as number;
  const shiftLeft = (max: number): void => {
    for (let i = 0; i < max; i++) symbols[i] = symbols[i + 1] as number;
  };
  for (let count = 0; count < output.length; count++) {
    output[count] = value;
    const next = counts[value + 256] as number;
    if (next >= (counts[value + 512] as number)) {
      if (nonZero-- > 0) {
        shiftLeft(nonZero);
        value = symbols[0] as number;
      }
    } else {
      const index = list[next + 1024] ?? 0;
      counts[value + 256] = next + 1;
      if (index !== 0) {
        shiftLeft(index);
        symbols[index] = value;
        value = symbols[0] as number;
      }
    }
  }
  return output;
}

/**
 * Rebuilds the classic .mul file packed inside a "LegacyMUL" UOP container.
 * The container holds the .mul cut into numbered chunks, named by `chunkName`.
 */
/**
 * Where the pieces of a file kept in a UOP container lie, in the order they
 * join, if it can be read where it lies: none of its pieces packed. Nothing
 * if any is packed, in which case `loadLegacyMulUop` unpacks the whole.
 */
export function legacyMulPieces(
  path: string,
  chunkName: (index: number) => string,
): { offset: number; length: number }[] | undefined {
  const fd = openSync(path, 'r');
  try {
    const index = readIndex(fstatSync(fd).size, fileReader(fd));
    const pieces: { offset: number; length: number }[] = [];
    for (let i = 0; ; i++) {
      const entry = index.get(uopHash(chunkName(i)));
      if (!entry) break;
      if (entry.flag !== 0) return undefined;
      pieces.push({ offset: entry.offset + entry.headerLength, length: entry.compressedLength });
    }
    if (pieces.length === 0) throw new Error(`no chunks named like "${chunkName(0)}" in ${path}`);
    return pieces;
  } finally {
    closeSync(fd);
  }
}

export function loadLegacyMulUop(path: string, chunkName: (index: number) => string): Buffer {
  const fd = openSync(path, 'r');
  try {
    const read = fileReader(fd);
    const index = readIndex(fstatSync(fd).size, read);
    const chunks: Buffer[] = [];
    let bytes = 0;
    for (let i = 0; ; i++) {
      const entry = index.get(uopHash(chunkName(i)));
      if (!entry) break;
      const chunk = readEntry(read, entry);
      if (!chunk) throw new Error(`unsupported UOP compression flag ${entry.flag}`);
      bytes += chunk.length;
      if (bytes > MAX_LEGACY_MUL_BYTES) throw new Error('UOP legacy MUL exceeds the size limit');
      chunks.push(chunk);
    }
    if (chunks.length === 0) throw new Error(`no chunks named like "${chunkName(0)}" in ${path}`);
    return Buffer.concat(chunks);
  } finally {
    closeSync(fd);
  }
}
