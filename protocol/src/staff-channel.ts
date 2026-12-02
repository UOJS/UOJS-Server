import { deflateRawSync, inflateRawSync } from 'node:zlib';

/**
 * The staff channel: requests and answers for the server's admin functions,
 * carried inside the game connection itself.
 *
 * Whatever sits on the game connection with the client (a client that speaks
 * it itself, as the headless test client does, or something built into or
 * beside one) speaks to the server through the connection the player is
 * already logged in on, so there is nothing more to sign in to and nothing
 * more to open in a firewall: whoever the character's account is, is who is
 * asking. The staff tool in tool/ does not use it: it is the web panel in a
 * window of its own, and signs in to the panel.
 *
 * Messages ride in the game's "general information" packet (0xBF) under a
 * subcommand of our own. A client that knows nothing of it ignores it, and
 * the server only ever answers, so a client without the tool never sees one.
 *
 *   0xBF, length (2), subcommand 0x554A (2),
 *   version (1), message id (4), flags (1), then part of the message
 *
 * A message is JSON as UTF-8, deflated if that is worth it, and cut into as
 * many packets as it needs: a game packet cannot be longer than 65535 bytes
 * and a list of every creature is. The last part has the LAST flag.
 */

export const STAFF_PACKET = 0xbf;
export const STAFF_SUBCOMMAND = 0x554a;
export const STAFF_VERSION = 1;
export const StaffFlag = { last: 1, deflated: 2 } as const;
/** Bytes of a message in one packet. */
export const STAFF_FRAGMENT = 60_000;
/** The most one message may come to once put back together and inflated. */
export const STAFF_MAX_MESSAGE = 8 * 1024 * 1024;
/** How long an unfinished message is kept after the last part of it that came. */
export const STAFF_MAX_AGE_MS = 30_000;
const HEADER = 3 + 2 + 1 + 4 + 1;
const WORTH_DEFLATING = 512;

/** One message as the game packets that carry it. */
export function staffFrames(id: number, message: unknown): Buffer[] {
  let body = Buffer.from(JSON.stringify(message), 'utf8');
  let flags = 0;
  if (body.length >= WORTH_DEFLATING) {
    body = deflateRawSync(body);
    flags |= StaffFlag.deflated;
  }
  const frames: Buffer[] = [];
  for (let at = 0; at === 0 || at < body.length; at += STAFF_FRAGMENT) {
    const part = body.subarray(at, at + STAFF_FRAGMENT);
    const frame = Buffer.alloc(HEADER + part.length);
    frame.writeUInt8(STAFF_PACKET, 0);
    frame.writeUInt16BE(frame.length, 1);
    frame.writeUInt16BE(STAFF_SUBCOMMAND, 3);
    frame.writeUInt8(STAFF_VERSION, 5);
    frame.writeUInt32BE(id >>> 0, 6);
    frame.writeUInt8(flags | (at + STAFF_FRAGMENT >= body.length ? StaffFlag.last : 0), 10);
    part.copy(frame, HEADER);
    frames.push(frame);
  }
  return frames;
}

/**
 * Puts messages back together from the parts that arrive. Give it what
 * follows the subcommand in each packet; it returns a message when its last
 * part has come. Anything malformed, too big or out of turn throws.
 *
 * A message whose parts stop coming is forgotten once nothing of it has come
 * for `maxAgeMs`, so one never finished does not take a place for good: only
 * `maxPending` messages may be unfinished at once. `now` is the time in
 * milliseconds, for a test to move.
 */
export class StaffAssembler {
  private readonly parts = new Map<number, { chunks: Buffer[]; size: number; at: number }>();

  private readonly maxMessage: number;
  private readonly maxPending: number;
  private readonly maxAgeMs: number;
  private readonly now: () => number;

  constructor(
    maxMessage = STAFF_MAX_MESSAGE,
    maxPending = 16,
    maxAgeMs = STAFF_MAX_AGE_MS,
    now: () => number = Date.now,
  ) {
    this.maxMessage = maxMessage;
    this.maxPending = maxPending;
    this.maxAgeMs = maxAgeMs;
    this.now = now;
  }

  /** How many messages are waiting for the rest of their parts. */
  get pending(): number {
    return this.parts.size;
  }

  add(payload: Buffer): { id: number; message: unknown } | undefined {
    if (payload.length < 6) throw new RangeError('staff message too short');
    if (payload.readUInt8(0) !== STAFF_VERSION)
      throw new RangeError('staff message of an unknown version');
    const id = payload.readUInt32BE(1);
    const flags = payload.readUInt8(5);
    const now = this.now();
    for (const [stale, { at }] of [...this.parts])
      if (now - at >= this.maxAgeMs) this.parts.delete(stale);
    let pending = this.parts.get(id);
    if (!pending) {
      if (this.parts.size >= this.maxPending)
        throw new RangeError('too many unfinished staff messages');
      this.parts.set(id, (pending = { chunks: [], size: 0, at: now }));
    }
    pending.at = now;
    pending.chunks.push(payload.subarray(6));
    pending.size += payload.length - 6;
    if (pending.size > this.maxMessage) {
      this.parts.delete(id);
      throw new RangeError('staff message too long');
    }
    if ((flags & StaffFlag.last) === 0) return undefined;
    this.parts.delete(id);
    const whole = Buffer.concat(pending.chunks);
    const json =
      (flags & StaffFlag.deflated) !== 0
        ? inflateRawSync(whole, { maxOutputLength: this.maxMessage })
        : whole;
    return { id, message: JSON.parse(json.toString('utf8')) };
  }
}
