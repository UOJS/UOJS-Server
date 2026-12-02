import { BLOWFISH_P, BLOWFISH_S, TWOFISH_Q0, TWOFISH_Q1 } from './tables.ts';

/**
 * The two block ciphers the client's encryption is built on, as their
 * authors published them: Blowfish (Schneier, 1993) and Twofish-128
 * (Schneier and others, 1998), encryption only, which is all the client's
 * stream ciphers use. Node's crypto has neither: Blowfish is in OpenSSL's
 * legacy provider, which it does not load, and Twofish was never in it.
 * Both are checked against their published test vectors.
 */

// ---- Blowfish ---------------------------------------------------------------------------

export class Blowfish {
  private readonly p = Uint32Array.from(BLOWFISH_P);
  private readonly s = Uint32Array.from(BLOWFISH_S);

  /** Keyed as Blowfish is: the key's bytes, round and round, into the P-array, then the boxes filled by encrypting. */
  constructor(key: readonly number[]) {
    let at = 0;
    for (let i = 0; i < 18; i++) {
      let word = 0;
      for (let j = 0; j < 4; j++) {
        word = ((word << 8) | key[at]!) >>> 0;
        at = (at + 1) % key.length;
      }
      this.p[i] = (this.p[i]! ^ word) >>> 0;
    }
    let block: [number, number] = [0, 0];
    for (let i = 0; i < 18; i += 2) {
      block = this.encrypt(block[0], block[1]);
      [this.p[i], this.p[i + 1]] = block;
    }
    for (let i = 0; i < 1024; i += 2) {
      block = this.encrypt(block[0], block[1]);
      [this.s[i], this.s[i + 1]] = block;
    }
  }

  private f(x: number): number {
    const s = this.s;
    return (
      (((s[x >>> 24]! + s[0x100 + ((x >>> 16) & 0xff)]!) ^ s[0x200 + ((x >>> 8) & 0xff)]!) +
        s[0x300 + (x & 0xff)]!) >>>
      0
    );
  }

  /** One 64-bit block, as its two big-endian halves. */
  encrypt(left: number, right: number): [number, number] {
    const p = this.p;
    let l = left >>> 0;
    let r = right >>> 0;
    for (let i = 0; i < 16; i += 2) {
      l = (l ^ p[i]!) >>> 0;
      r = (r ^ this.f(l)) >>> 0;
      r = (r ^ p[i + 1]!) >>> 0;
      l = (l ^ this.f(r)) >>> 0;
    }
    return [(r ^ p[17]!) >>> 0, (l ^ p[16]!) >>> 0];
  }
}

// ---- Twofish-128 ---------------------------------------------------------------------------

const MDS_POLY = 0x169;
const RS_POLY = 0x14d;

/** Multiplies in GF(2^8) under a reducing polynomial. */
function gfMul(a: number, b: number, poly: number): number {
  let out = 0;
  while (b > 0) {
    if (b & 1) out ^= a;
    a <<= 1;
    if (a & 0x100) a ^= poly;
    b >>= 1;
  }
  return out;
}

const MDS: readonly (readonly number[])[] = [
  [0x01, 0xef, 0x5b, 0x5b],
  [0x5b, 0xef, 0xef, 0x01],
  [0xef, 0x5b, 0x01, 0xef],
  [0xef, 0x01, 0xef, 0x5b],
];

const RS: readonly (readonly number[])[] = [
  [0x01, 0xa4, 0x55, 0x87, 0x5a, 0x58, 0xdb, 0x9e],
  [0xa4, 0x56, 0x82, 0xf3, 0x1e, 0xc6, 0x68, 0xe5],
  [0x02, 0xa1, 0xfc, 0xc1, 0x47, 0xae, 0x3d, 0x19],
  [0xa4, 0x55, 0x87, 0x5a, 0x58, 0xdb, 0x9e, 0x03],
];

/** The MDS matrix times each byte alone, in its column's place: four tables of 256 words, so h is four lookups. */
const MDS_TABLES: readonly Uint32Array[] = [0, 1, 2, 3].map((column) => {
  const table = new Uint32Array(256);
  for (let x = 0; x < 256; x++) {
    let word = 0;
    for (let row = 0; row < 4; row++) word |= gfMul(MDS[row]![column]!, x, MDS_POLY) << (8 * row);
    table[x] = word >>> 0;
  }
  return table;
});

const rol = (x: number, n: number): number => ((x << n) | (x >>> (32 - n))) >>> 0;
const ror = (x: number, n: number): number => ((x >>> n) | (x << (32 - n))) >>> 0;
const byteOf = (x: number, i: number): number => (x >>> (8 * i)) & 0xff;

/** The function h of a 128-bit key: the q permutations with two key words, then the MDS matrix. */
function h(x: number, l0: number, l1: number): number {
  const q = (which: 0 | 1, b: number): number => (which === 0 ? TWOFISH_Q0 : TWOFISH_Q1)[b]!;
  const y0 = q(1, q(0, q(0, byteOf(x, 0)) ^ byteOf(l1, 0)) ^ byteOf(l0, 0));
  const y1 = q(0, q(0, q(1, byteOf(x, 1)) ^ byteOf(l1, 1)) ^ byteOf(l0, 1));
  const y2 = q(1, q(1, q(0, byteOf(x, 2)) ^ byteOf(l1, 2)) ^ byteOf(l0, 2));
  const y3 = q(0, q(1, q(1, byteOf(x, 3)) ^ byteOf(l1, 3)) ^ byteOf(l0, 3));
  return (
    (MDS_TABLES[0]![y0]! ^ MDS_TABLES[1]![y1]! ^ MDS_TABLES[2]![y2]! ^ MDS_TABLES[3]![y3]!) >>> 0
  );
}

export class Twofish128 {
  private readonly k = new Uint32Array(40);
  private readonly s0: number;
  private readonly s1: number;

  /** Keyed with 16 bytes, read as little-endian words as the cipher's authors read them. */
  constructor(key: Uint8Array) {
    if (key.length !== 16) throw new Error('Twofish-128 takes a key of 16 bytes');
    const m = [0, 1, 2, 3].map((i) =>
      new DataView(key.buffer, key.byteOffset).getUint32(i * 4, true),
    );
    const me = [m[0]!, m[2]!];
    const mo = [m[1]!, m[3]!];
    // S: the RS code of each 8 key bytes; g takes them the last first (S1, then S0).
    const rsWord = (bytes: Uint8Array): number => {
      let word = 0;
      for (let row = 0; row < 4; row++) {
        let value = 0;
        for (let col = 0; col < 8; col++) value ^= gfMul(RS[row]![col]!, bytes[col]!, RS_POLY);
        word |= value << (8 * row);
      }
      return word >>> 0;
    };
    this.s0 = rsWord(key.subarray(0, 8));
    this.s1 = rsWord(key.subarray(8, 16));
    const rho = 0x01010101;
    for (let i = 0; i < 20; i++) {
      const a = h(Math.imul(2 * i, rho) >>> 0, me[0]!, me[1]!);
      const b = rol(h(Math.imul(2 * i + 1, rho) >>> 0, mo[0]!, mo[1]!), 8);
      this.k[2 * i] = (a + b) >>> 0;
      this.k[2 * i + 1] = rol((a + 2 * b) >>> 0, 9);
    }
  }

  private g(x: number): number {
    return h(x, this.s1, this.s0);
  }

  /** Encrypts one 16-byte block in place. */
  encryptBlock(block: Uint8Array, at = 0): void {
    const view = new DataView(block.buffer, block.byteOffset + at, 16);
    const k = this.k;
    let r0 = (view.getUint32(0, true) ^ k[0]!) >>> 0;
    let r1 = (view.getUint32(4, true) ^ k[1]!) >>> 0;
    let r2 = (view.getUint32(8, true) ^ k[2]!) >>> 0;
    let r3 = (view.getUint32(12, true) ^ k[3]!) >>> 0;
    for (let round = 0; round < 16; round++) {
      const t0 = this.g(r0);
      const t1 = this.g(rol(r1, 8));
      const f0 = (t0 + t1 + k[2 * round + 8]!) >>> 0;
      const f1 = (t0 + 2 * t1 + k[2 * round + 9]!) >>> 0;
      const n2 = ror((r2 ^ f0) >>> 0, 1);
      const n3 = (rol(r3, 1) ^ f1) >>> 0;
      r2 = r0;
      r3 = r1;
      r0 = n2;
      r1 = n3;
    }
    view.setUint32(0, (r2 ^ k[4]!) >>> 0, true);
    view.setUint32(4, (r3 ^ k[5]!) >>> 0, true);
    view.setUint32(8, (r0 ^ k[6]!) >>> 0, true);
    view.setUint32(12, (r1 ^ k[7]!) >>> 0, true);
  }
}
