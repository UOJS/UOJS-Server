import { createHash } from 'node:crypto';
import { clientVersion, type ClientVersion } from '@uojs/protocol';
import { noCipher, type Cipher } from '../cipher.ts';
import { ProtocolError } from '../framing.ts';
import { Blowfish, Twofish128 } from './block-ciphers.ts';
import { GAME_IVS, GAME_KEYS, GAME_START_IV } from './tables.ts';

/**
 * The official client's encryption, as a server takes it off and puts it on.
 *
 * A client encrypts what it sends: on the login connection with a stream of
 * bytes from two 32-bit words, seeded by the connection's seed and keyed by
 * three words its version gives; on the game connection with Twofish (from
 * 2.0.4) or Blowfish (before), seeded by the key the login server gave it.
 * From 2.0.4 the game connection's replies are encrypted too, with the MD5 of
 * the first Twofish table, round and round. Clients with their encryption
 * taken off (ClassicUO, a patched client) send it all plain.
 *
 * Learned from ClassicUO's client side of it (src/ClassicUO.Client/Network/
 * Encryption, BSD-2-Clause), and written here from that understanding: the
 * block ciphers are checked against their published test vectors, the rest
 * against a client written the other way round in the tests.
 */

/**
 * How a client encrypts, by its version: its login variant, and its game
 * connection's. The names are the client's eras of it.
 */
export type ClientCrypt =
  /** Before 1.25.35: the first login stream, Blowfish in the game. */
  | 'old'
  /** 1.25.36 alone: a login stream of its own. */
  | '1.25.36'
  /** To 2.0.0: the login stream of every later client, Blowfish in the game. */
  | 'blowfish'
  /** 2.0.1 to 2.0.3: Blowfish in the game, then Twofish over it. */
  | '2.0.3'
  /** From 2.0.4: Twofish in the game, and the replies under MD5. */
  | 'twofish';

export interface ClientKeys {
  crypt: ClientCrypt;
  keys: readonly [number, number, number];
}

const packed = (major: number, minor: number, build: number, patch: number): number =>
  ((major << 24) | (minor << 16) | (build << 8) | patch) >>> 0;

/** Client 2.0.0x, whose keys are its own. */
const CV_200X = packed(2, 0, 0, 0x78);

/** A client's login keys and kind of encryption, from its version. */
export function clientKeys(version: ClientVersion): ClientKeys {
  const { major: a, minor: b, revision: c, patch: d } = version;
  const v = packed(a, b, c, d & 0xff);
  if (v === CV_200X) return { crypt: '2.0.3', keys: [0x2d13a5fc, 0x2d13a5fd, 0xa39d527f] };
  // 32-bit arithmetic throughout, as the client does it.
  let t = (((((a << 9) | b) << 10) | c) ^ (Math.imul(c, c) << 5)) | 0;
  const k2 =
    ((t << 4) ^
      Math.imul(b, b) ^
      Math.imul(b, 0x0b000000) ^
      Math.imul(c, 0x380000) ^
      0x2c13a5fd) >>>
    0;
  t = (Math.imul((((a << 9) | c) << 10) | b | 0, 8) ^ Math.imul(Math.imul(c, c), 0x0c00)) | 0;
  const k3 =
    (t ^ Math.imul(b, b) ^ Math.imul(b, 0x6800000) ^ Math.imul(c, 0x1c0000) ^ 0xa31d527f) >>> 0;
  const k1 = (k2 - 1) >>> 0;
  const keys = [k1, k2, k3] as const;
  if (v < packed(1, 25, 35, 0)) return { crypt: 'old', keys };
  if (v === packed(1, 25, 36, 0)) return { crypt: '1.25.36', keys };
  if (v <= packed(2, 0, 0, 0)) return { crypt: 'blowfish', keys };
  if (v <= packed(2, 0, 3, 0)) return { crypt: '2.0.3', keys };
  return { crypt: 'twofish', keys };
}

// ---- the login connection ---------------------------------------------------------------

/**
 * The login stream: each byte XORed with the low byte of a word that moves on
 * a step for every byte. What the client puts on is taken off the same way.
 */
export class LoginCipher implements Cipher {
  private key0 = 0;
  private key1 = 0;
  private crypt: ClientCrypt = 'twofish';
  private keys: readonly [number, number, number] = [0, 0, 0];

  constructor(seed: number, client: ClientKeys) {
    this.restart(seed, client);
  }

  /** Back to the stream's start, with these keys: one cipher tries many versions' keys without being made again. */
  restart(seed: number, client: ClientKeys): void {
    const s = seed >>> 0;
    this.key0 = ((((~s ^ 0x1357) << 16) | ((s ^ 0xffffaaaa) & 0xffff)) >>> 0) as number;
    this.key1 = (((s ^ 0x43210000) >>> 16) | ((~s ^ 0xabcdffff) & 0xffff0000)) >>> 0;
    this.crypt = client.crypt;
    this.keys = client.keys;
  }

  private step(): number {
    const out = this.key0 & 0xff;
    const t0 = this.key0;
    const t1 = this.key1;
    const [k1, k2, k3] = this.keys;
    if (this.crypt === 'old') {
      this.key0 = (((t0 >>> 1) | (t1 << 31)) ^ k2) >>> 0;
      this.key1 = (((t1 >>> 1) | (t0 << 31)) ^ k1) >>> 0;
    } else if (this.crypt === '1.25.36') {
      const next1 =
        ((k1 >>> (Math.imul(Math.imul(5, t1), t1) & 0x1f)) +
          Math.imul(t1, k1) +
          Math.imul(Math.imul(t0, t0), 0x35ce9581) +
          0x07afcc37) >>>
        0;
      this.key0 =
        ((k2 >>> (Math.imul(Math.imul(3, t0), t0) & 0x1f)) +
          Math.imul(t0, k2) +
          Math.imul(Math.imul(next1, next1), 0x4c3a1353) +
          0x16ef783f) >>>
        0;
      this.key1 = next1;
    } else {
      this.key1 = (((((((t1 >>> 1) | (t0 << 31)) ^ k1) >>> 1) | (t0 << 31)) ^ k2) >>> 0) as number;
      this.key0 = (((t0 >>> 1) | (t1 << 31)) ^ k3) >>> 0;
    }
    return out;
  }

  /** The next byte of the stream: what the next byte the client sends is XORed with. */
  keyByte(): number {
    return this.step();
  }

  /** Takes the client's encryption off. */
  decrypt(data: Buffer): Buffer {
    const out = Buffer.allocUnsafe(data.length);
    for (let i = 0; i < data.length; i++) out[i] = data[i]! ^ this.step();
    return out;
  }

  /** The login connection's replies are plain. */
  encrypt(data: Buffer): Buffer {
    return data;
  }

  /** Puts the client's encryption on: the same stream. For a client of the tests. */
  clientEncrypt(data: Buffer): Buffer {
    return this.decrypt(data);
  }
}

// ---- the game connection -----------------------------------------------------------------

/** The client's 24 Blowfish keys, keyed once and kept. */
let gameBlowfish: Blowfish[] | undefined;
const blowfishOf = (index: number): Blowfish =>
  (gameBlowfish ??= GAME_KEYS.map((key) => new Blowfish(key)))[index]!;

/** Bytes of the Blowfish stream before it moves on to the next key and starts again. */
const BLOWFISH_SPAN = 21036;

/**
 * The game connection's Blowfish stream, before 2.0.4: Blowfish in 64-bit
 * cipher feedback, starting from the client's first key and eight bytes,
 * and every 21036 bytes moving three keys on (round 11) and starting again.
 */
class BlowfishStream {
  private table = 1;
  private register: number[] = [...GAME_START_IV];
  private block = 0;
  private stream = 0;

  private next(): void {
    if (this.stream === BLOWFISH_SPAN) {
      this.table = (this.table + 3) % 11;
      this.register = [...GAME_IVS[this.table]!];
      this.stream = 0;
      this.block = 0;
    }
    if (this.block === 0) {
      const r = this.register;
      const [l, rr] = blowfishOf(this.table).encrypt(
        ((r[0]! << 24) | (r[1]! << 16) | (r[2]! << 8) | r[3]!) >>> 0,
        ((r[4]! << 24) | (r[5]! << 16) | (r[6]! << 8) | r[7]!) >>> 0,
      );
      this.register = [
        l >>> 24,
        (l >>> 16) & 0xff,
        (l >>> 8) & 0xff,
        l & 0xff,
        rr >>> 24,
        (rr >>> 16) & 0xff,
        (rr >>> 8) & 0xff,
        rr & 0xff,
      ];
    }
  }

  /** Takes it off: the byte that came, the client's, is what is fed back. */
  decryptByte(byte: number): number {
    this.next();
    const plain = byte ^ this.register[this.block]!;
    this.register[this.block] = byte;
    this.block = (this.block + 1) % 8;
    this.stream++;
    return plain;
  }

  /** Puts it on, as the client does: what it sends is fed back. */
  encryptByte(byte: number): number {
    this.next();
    const sent = byte ^ this.register[this.block]!;
    this.register[this.block] = sent;
    this.block = (this.block + 1) % 8;
    this.stream++;
    return sent;
  }
}

/**
 * The game connection's Twofish stream, from 2.0.3: the bytes 0 to 255
 * encrypted with Twofish keyed by the seed, a table XORed over what is sent,
 * encrypted again for each 256 bytes.
 */
class TwofishStream {
  private readonly cipher: Twofish128;
  readonly table = new Uint8Array(256);
  private at = 0;

  constructor(seed: number) {
    const key = new Uint8Array(16);
    for (let i = 0; i < 16; i += 4) {
      key[i] = (seed >>> 24) & 0xff;
      key[i + 1] = (seed >>> 16) & 0xff;
      key[i + 2] = (seed >>> 8) & 0xff;
      key[i + 3] = seed & 0xff;
    }
    this.cipher = new Twofish128(key);
    for (let i = 0; i < 256; i++) this.table[i] = i;
    this.refresh();
  }

  private refresh(): void {
    for (let i = 0; i < 256; i += 16) this.cipher.encryptBlock(this.table, i);
    this.at = 0;
  }

  xorByte(byte: number): number {
    if (this.at >= 256) this.refresh();
    return byte ^ this.table[this.at++]!;
  }
}

/**
 * A game connection's encryption, as the server has it: what the client sends
 * taken off (Blowfish, Twofish, or Blowfish under Twofish), and from 2.0.4
 * what the server sends put on, with the 16 bytes of the MD5 of the first
 * Twofish table, round and round.
 */
export class GameCipher implements Cipher {
  readonly crypt: 'blowfish' | '2.0.3' | 'twofish';
  private readonly blowfish: BlowfishStream | undefined;
  private readonly twofish: TwofishStream | undefined;
  private readonly reply: Uint8Array | undefined;
  private replyAt = 0;

  constructor(seed: number, crypt: 'blowfish' | '2.0.3' | 'twofish') {
    this.crypt = crypt;
    if (crypt !== 'twofish') this.blowfish = new BlowfishStream();
    if (crypt !== 'blowfish') this.twofish = new TwofishStream(seed >>> 0);
    if (crypt === 'twofish') this.reply = createHash('md5').update(this.twofish!.table).digest();
  }

  decrypt(data: Buffer): Buffer {
    const out = Buffer.allocUnsafe(data.length);
    for (let i = 0; i < data.length; i++) {
      let byte = data[i]!;
      // Put on Blowfish first and Twofish over it: taken off the other way round.
      if (this.twofish) byte = this.twofish.xorByte(byte);
      if (this.blowfish) byte = this.blowfish.decryptByte(byte);
      out[i] = byte;
    }
    return out;
  }

  encrypt(data: Buffer): Buffer {
    const reply = this.reply;
    if (!reply) return data;
    const out = Buffer.allocUnsafe(data.length);
    for (let i = 0; i < data.length; i++) {
      out[i] = data[i]! ^ reply[this.replyAt]!;
      this.replyAt = (this.replyAt + 1) & 0x0f;
    }
    return out;
  }

  /** Puts the client's encryption on what it sends. For a client of the tests. */
  clientEncrypt(data: Buffer): Buffer {
    const out = Buffer.allocUnsafe(data.length);
    for (let i = 0; i < data.length; i++) {
      let byte = data[i]!;
      if (this.blowfish) byte = this.blowfish.encryptByte(byte);
      if (this.twofish) byte = this.twofish.xorByte(byte);
      out[i] = byte;
    }
    return out;
  }

  /** Takes the server's encryption off what it sends: the same stream. For a client of the tests. */
  clientDecrypt(data: Buffer): Buffer {
    return this.encrypt(data);
  }
}

// ---- telling what a client is -------------------------------------------------------------

/** The account login (0x80): its id, a name and a password of 30 bytes each, and a byte more. */
const LOGIN_LENGTH = 62;

/**
 * Whether 30 bytes are a field as the client sends one: some characters it
 * may have, then nothing but zeros.
 */
function field(bytes: Buffer, at: number, allowed: (byte: number) => boolean): boolean {
  let i = at;
  while (i < at + 30 && allowed(bytes[i]!)) i++;
  if (i === at) return false;
  for (; i < at + 30; i++) if (bytes[i] !== 0) return false;
  return true;
}

/** What an account name may be made of here: letters, digits, dots, dashes and underscores. */
const nameByte = (b: number): boolean =>
  (b >= 0x30 && b <= 0x39) ||
  (b >= 0x41 && b <= 0x5a) ||
  (b >= 0x61 && b <= 0x7a) ||
  b === 0x2e ||
  b === 0x2d ||
  b === 0x5f;
/** What a password may be: the printable characters. */
const passwordByte = (b: number): boolean => b >= 0x20 && b <= 0x7e;

/**
 * Whether 62 bytes are an account login as a client sends one: an account
 * name as names are here, and a password of printable characters. Strict,
 * as the keys of two versions can give streams alike for much of a login.
 */
export function looksLikeLogin(bytes: Buffer): boolean {
  return (
    bytes.length >= LOGIN_LENGTH &&
    bytes[0] === 0x80 &&
    field(bytes, 1, nameByte) &&
    field(bytes, 31, passwordByte)
  );
}

export type Detected =
  | { encrypted: false }
  | {
      encrypted: true;
      cipher: LoginCipher | GameCipher;
      crypt: ClientCrypt;
      version?: ClientVersion;
    };

/**
 * What a client's first packet after its seed says of its encryption: none
 * (a plain account login or game login), or which, with the cipher to take
 * it off from there on. Undefined while too little has come to tell; null
 * when nothing fits.
 *
 * A game login (0x91) carries the seed, which is the key the login server
 * gave: its first five bytes, taken off, are 0x91 and that key. An account
 * login (0x80) is taken off with the keys of the version the client said
 * (0xEF); a client of before 6.0.5, which says none, is taken off with each
 * version's keys in turn until one gives an account login.
 */
export function detectClient(
  seed: number,
  version: ClientVersion | undefined,
  bytes: Buffer,
): Detected | undefined | null {
  if (bytes.length === 0) return undefined;
  const key = [(seed >>> 24) & 0xff, (seed >>> 16) & 0xff, (seed >>> 8) & 0xff, seed & 0xff];
  const isGameLogin = (b: Buffer): boolean =>
    b[0] === 0x91 && b[1] === key[0] && b[2] === key[1] && b[3] === key[2] && b[4] === key[3];

  // Plain: a game login with its key, or an account login, as any client sends them with encryption off.
  if (bytes.length >= 5 && isGameLogin(bytes)) return { encrypted: false };
  if (bytes[0] === 0x80) {
    if (bytes.length < LOGIN_LENGTH) return undefined;
    if (looksLikeLogin(bytes)) return { encrypted: false };
  }

  // A game login, encrypted with the seed.
  if (bytes.length < 5) return undefined;
  for (const crypt of ['twofish', 'blowfish', '2.0.3'] as const) {
    const cipher = new GameCipher(seed, crypt);
    if (isGameLogin(cipher.decrypt(bytes.subarray(0, 5))))
      return { encrypted: true, cipher: new GameCipher(seed, crypt), crypt };
  }

  // An account login, encrypted with its version's keys.
  if (bytes.length < LOGIN_LENGTH) return undefined;
  const head = bytes.subarray(0, LOGIN_LENGTH);
  const fits = (client: ClientKeys): boolean =>
    looksLikeLogin(new LoginCipher(seed, client).decrypt(head));
  if (version) {
    const client = clientKeys(version);
    if (fits(client))
      return {
        encrypted: true,
        cipher: new LoginCipher(seed, client),
        crypt: client.crypt,
        version,
      };
  }
  // Without a version said, or a wrong one: each version's keys, the newest first. The stream's
  // first byte comes of the seed alone, the same for every version: an account login it is not, it is
  // none. Then each version is dropped at the first byte of the name it cannot be, which for most is
  // the first or second, so that bytes anyone may send cost little to turn away.
  const cipher = new LoginCipher(seed, clientKeys(CANDIDATES_FIRST));
  if ((head[0]! ^ cipher.keyByte()) !== 0x80) return null;
  for (const { version: found, client } of oldClientKeys()) {
    cipher.restart(seed, client);
    cipher.keyByte();
    let i = 1;
    for (; i <= NAME_PREFIX; i++) {
      const b = head[i]! ^ cipher.keyByte();
      if (!nameByte(b) && !(b === 0 && i > 1)) break;
    }
    if (i <= NAME_PREFIX) continue;
    if (fits(client))
      return {
        encrypted: true,
        cipher: new LoginCipher(seed, client),
        crypt: client.crypt,
        version: found,
      };
  }
  return null;
}

/** Bytes of an account name looked at before a version's whole login is: a name has one at least. */
const NAME_PREFIX = 4;

/** The first of the candidates: any version would do to take the first byte off. */
const CANDIDATES_FIRST = clientVersion(2, 0, 0, 0x78);

/** Each candidate version with its keys, worked out once. */
let oldClients: { version: ClientVersion; client: ClientKeys }[] | undefined;
function oldClientKeys(): { version: ClientVersion; client: ClientKeys }[] {
  return (oldClients ??= [...candidateVersions()].map((version) => ({
    version,
    client: clientKeys(version),
  })));
}

/**
 * The versions a client of before 6.0.5 may be, whose login keys differ, the
 * newest first: 2.x to 7.x with a minor of 0 to 9 (the clients have had 0),
 * 1.x with any minor (1.25, 1.26), and any build to 255.
 */
function* candidateVersions(): Generator<ClientVersion> {
  yield CANDIDATES_FIRST;
  for (let major = 7; major >= 1; major--)
    for (let minor = major === 1 ? 99 : 9; minor >= 0; minor--)
      for (let build = 255; build >= 0; build--) yield clientVersion(major, minor, build, 0);
}

// ---- a connection's encryption, settled --------------------------------------------------

/** A client without encryption, where the shard requires it: told so, as a problem of communication. */
export class EncryptionRequired extends ProtocolError {}

/** A connection's encryption once settled: the cipher from here on, and what has come so far with it taken off. */
export interface Settled {
  cipher: Cipher;
  input: Buffer;
  encryption: ClientCrypt | 'none';
  /** The version a client of before 6.0.5 was found by, its keys being its version's. */
  version?: ClientVersion;
}

/**
 * Settles a connection's encryption from what has come after its seed.
 * Undefined while too little has come to tell. Throws a ProtocolError for
 * what no client sends, and an EncryptionRequired for a client without
 * encryption where it is required.
 */
export function settleEncryption(
  seed: number,
  version: ClientVersion | undefined,
  raw: Buffer,
  required: boolean,
): Settled | undefined {
  const found = detectClient(seed, version, raw);
  if (found === undefined) return undefined;
  if (found === null)
    throw new ProtocolError(
      "the client's first packet is neither a login nor encrypted as any client's is",
    );
  if (!found.encrypted) {
    if (required) throw new EncryptionRequired('a client without encryption, where it is required');
    return { cipher: noCipher, input: raw, encryption: 'none' };
  }
  return {
    cipher: found.cipher,
    input: found.cipher.decrypt(raw),
    encryption: found.crypt,
    ...(found.version ? { version: found.version } : {}),
  };
}
