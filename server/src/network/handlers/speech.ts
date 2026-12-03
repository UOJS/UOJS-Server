import type { PacketReader } from '@uojs/protocol';
import { who } from '../../events.ts';
import { canSee, reveal } from '../../world/hiding.ts';
import type { Mobile } from '../../world/mobile.ts';
import { ProtocolError, type Connection, type HandlerEntry } from '../connection.ts';
import { MessageType, tellRefusal, unicodeMessage } from '../outgoing/items.ts';

const MAX_SPEECH_LENGTH = 128;
const DEFAULT_HUE = 0x3b2;
const SPEECH_FONT = 3;
/** Set in the type byte when the text is preceded by keyword numbers and encoded as UTF-8. */
const ENCODED = 0xc0;

/** How many tiles each kind of speech carries. */
function speechRange(type: number): number {
  if (type === MessageType.whisper) return 1;
  if (type === MessageType.yell) return 18;
  return 15;
}

/**
 * The kinds of speech a player's client may make: plain words, an emote, a
 * whisper, a yell, and words for their guild or alliance. Any other kind a
 * packet names (a system message, a label, a spell's words) is plain speech:
 * nobody is shown a player's words as if the game had said them.
 */
const SPOKEN: ReadonlySet<number> = new Set([
  MessageType.regular,
  MessageType.emote,
  MessageType.whisper,
  MessageType.yell,
  MessageType.guild,
  MessageType.alliance,
]);

function say(
  conn: Connection,
  asked: number,
  hue: number,
  language: string,
  raw: string,
  keywords: readonly number[] = [],
): void {
  const mobile: Mobile | undefined = conn.mobile;
  if (!mobile) throw new ProtocolError('no character in the world');
  let type = SPOKEN.has(asked) ? asked : MessageType.regular;
  // Control characters have no place in speech and can garble other clients' journals.
  const text = raw
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, MAX_SPEECH_LENGTH);
  // A command, for whoever may use it. Every command is a script's, the staff's among them.
  if (text.length === 0 || conn.ctx.scripts.command(mobile, text)) return;

  const forbidden = conn.ctx.world.forbidden?.('speak', mobile, text);
  if (forbidden !== undefined) return tellRefusal(conn, forbidden);
  // Guild and alliance speech ("\" and "|" in the client) are the "guilds" system's to carry, where it takes them (from Samurai Empire on).
  if (type === MessageType.guild || type === MessageType.alliance) {
    const guilds = conn.ctx.world.services.get('guilds') as
      { chat?(who: unknown, type: number, text: string, hue: number): boolean } | undefined;
    if (guilds?.chat?.(conn.ctx.scripts.being(mobile), type, text, hue) === true) return;
    // Words for a guild that nobody carries to one are said aloud, as plain speech.
    type = MessageType.regular;
  }
  reveal(conn.ctx.world, mobile);
  // Before anyone hears: a ghost that speaks shows itself (game/combat/ghosts.ts).
  conn.ctx.world.speaking?.(mobile);
  conn.ctx.world.events.emit('player.speech', {
    ...who(mobile),
    account: conn.account?.username ?? '',
    text,
    kind: type,
  });
  const spoken = (words: string): Buffer =>
    unicodeMessage({
      serial: mobile.serial,
      graphic: mobile.body,
      type,
      hue: hue >= 2 && hue <= 0x3e9 ? hue : DEFAULT_HUE,
      // Speech is always shown in the one font, whichever the client names.
      font: SPEECH_FONT,
      language,
      name: mobile.name,
      text: words,
    });
  // Heard by those near who can see the speaker and have a clear line to them: not through walls, and not a hidden one's words.
  const world = conn.ctx.world;
  const hearers = world
    .mobilesInRange(mobile.map, mobile.x, mobile.y, speechRange(type))
    .filter(
      (listener) =>
        listener.npc !== undefined ||
        (canSee(listener, mobile, world) && world.sees(listener, mobile)),
    );
  // Not everyone may hear the words as they were said: a ghost's are moans to the living. Whose to say is a script's.
  const garbled = conn.ctx.world.garbled?.(mobile, hearers, text);
  const packet = spoken(text);
  const moaned = garbled ? spoken(garbled.text) : undefined;
  for (const listener of hearers)
    listener.client?.send(moaned && !garbled?.understands(listener) ? moaned : packet);
  // After the words have been shown, so a vendor's answer comes after the question.
  conn.ctx.scripts.heard(mobile, text, keywords, garbled);
}

/**
 * 0xAD: speech in Unicode. When the client recognises words from its keyword
 * list it flags the packet, puts the keyword numbers first (12 bits each,
 * packed) and sends the text as UTF-8; otherwise the text is UTF-16.
 */
function unicodeSpeech(conn: Connection, reader: PacketReader): void {
  const rawType = reader.u8();
  const hue = reader.u16();
  reader.skip(2); // the font the client names, which speech is not shown in
  const language = reader.ascii(4);

  if ((rawType & ENCODED) === 0) {
    say(conn, rawType, hue, language, reader.unicodeNull());
    return;
  }

  let value = reader.u16();
  const count = value >> 4;
  // The count takes 12 bits, leaving 4 bits of the first keyword; keywords then alternate
  // between finishing with one more byte and starting fresh with two.
  let held = value & 0xf;
  const keywords: number[] = [];
  for (let i = 0; i < count && i < 50; i++) {
    if ((i & 1) === 0) {
      keywords.push((held << 8) | reader.u8());
    } else {
      value = reader.u16();
      keywords.push(value >> 4);
      held = value & 0xf;
    }
  }
  say(conn, rawType & ~ENCODED, hue, language, reader.utf8Null(), keywords);
}

/** 0x03: speech from clients older than Unicode support. */
function asciiSpeech(conn: Connection, reader: PacketReader): void {
  const type = reader.u8();
  const hue = reader.u16();
  reader.skip(2); // the font
  say(conn, type, hue, 'ENU', reader.ascii(reader.remaining));
}

export const speechHandlers: readonly (readonly [number, HandlerEntry])[] = [
  [0xad, { states: ['ingame'], handle: unicodeSpeech }],
  [0x03, { states: ['ingame'], handle: asciiSpeech }],
];
