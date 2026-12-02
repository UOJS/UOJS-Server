import type { PacketReader } from '@uojs/protocol';
import type { Mobile } from '../../world/mobile.ts';
import { ProtocolError, type Connection, type HandlerEntry } from '../connection.ts';

/**
 * What players ask of the game from the client's own windows, where a
 * script's system gives the answer: the Help button (0x9B), the Chat button
 * and the chat window (0xB5, 0xB3), a paperdoll's profile scroll (0xB8),
 * naming a pet on its paperdoll (0x75), and the race window of Mondain's
 * Legacy's heritage (0xBF 0x2A, read in magic.ts with the other 0xBF). Layouts are ServUO's readers
 * (PacketHandlers.cs ProfileReq and RenameRequest, ChatSystem.cs), checked
 * against what ClassicUO sends (OutgoingPackets.cs). The world hands each on
 * (`clientRequest`) to the system that answers it: "help", "chat",
 * "profiles", "pets" for renaming, and "heritage".
 */

function player(conn: Connection): Mobile {
  if (!conn.mobile) throw new ProtocolError('no character in the world');
  return conn.mobile;
}

/** Control characters have no place in what is written. */
const clean = (text: string): string => text.replace(/[\u0000-\u001f\u007f]/g, '');

/** What is asked, as the systems are handed it. Serials are of mobiles in the world. */
export type ClientRequest =
  /** The Help button. */
  | { kind: 'help' }
  /** The Chat button: the chat window opened, with the name the client offers (ServUO uses the character's own). */
  | { kind: 'chat-open'; name: string }
  /** Something done in the chat window, by ServUO's action numbers: 0x61 a message, 0x62 joining, 0x63 making a channel, 0x43 leaving. */
  | { kind: 'chat'; action: number; language: string; param: string }
  /** A paperdoll's profile asked for, or (with `text`) written. */
  | { kind: 'profile'; of: number; text?: string }
  /** A new name for a creature typed on its paperdoll. */
  | { kind: 'rename'; of: number; name: string }
  /** The looks chosen in the client's race window (0xBF 0x2A), or nothing if it was closed. */
  | {
      kind: 'heritage';
      looks?: { hue: number; hair: number; hairHue: number; beard: number; beardHue: number };
    };

/**
 * 0xBF 0x2A: the client's race window answered (ServUO's HeritageTransform).
 * Closed, it is the subcommand alone (five bytes in all); chosen, five words
 * follow: the skin, the hair and its colour, the beard and its colour.
 */
export function raceWindowReply(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  if (reader.remaining < 10)
    return void conn.ctx.world.clientRequest?.(mobile, { kind: 'heritage' });
  const [hue, hair, hairHue, beard, beardHue] = [
    reader.u16(),
    reader.u16(),
    reader.u16(),
    reader.u16(),
    reader.u16(),
  ];
  conn.ctx.world.clientRequest?.(mobile, {
    kind: 'heritage',
    looks: { hue, hair, hairHue, beard, beardHue },
  });
}

/** The longest profile ServUO takes: a longer one is passed over. */
export const MAX_PROFILE = 511;

/** 0x9B: the Help button. The rest of the packet is empty. */
function help(conn: Connection): void {
  conn.ctx.world.clientRequest?.(player(conn), { kind: 'help' });
}

/** 0xB5: the Chat button. A byte, then the name typed (or the last one used), 30 UTF-16 characters at most. */
function openChat(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  reader.skip(1);
  const name = clean(reader.unicodeNull()).trim().slice(0, 30);
  conn.ctx.world.clientRequest?.(mobile, { kind: 'chat-open', name });
}

/** 0xB3: something done in the chat window: the client's language (4 bytes), the action, and what goes with it in UTF-16 to a NUL. */
function chatAction(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  const language = reader.ascii(4);
  const action = reader.u16();
  const param = clean(reader.unicodeNull()).slice(0, 512);
  conn.ctx.world.clientRequest?.(mobile, { kind: 'chat', action, language, param });
}

/** 0xB8: a profile asked for (0), or written (1): then a word that is passed over, the length in characters and the text in UTF-16. */
function profile(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  const type = reader.u8();
  const of = reader.u32();
  if (type === 0) return void conn.ctx.world.clientRequest?.(mobile, { kind: 'profile', of });
  if (type !== 1) return;
  reader.skip(2);
  const length = reader.u16();
  if (length > MAX_PROFILE) return;
  let text = '';
  for (let i = 0; i < length && reader.remaining >= 2; i++)
    text += String.fromCharCode(reader.u16());
  // Line breaks are kept; other control characters are not.
  conn.ctx.world.clientRequest?.(mobile, {
    kind: 'profile',
    of,
    text: text.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ''),
  });
}

/** 0x75: a creature renamed from its paperdoll: its serial and the name, 30 bytes. */
function rename(conn: Connection, reader: PacketReader): void {
  const mobile = player(conn);
  const of = reader.u32();
  const name = clean(reader.ascii(30));
  conn.ctx.world.clientRequest?.(mobile, { kind: 'rename', of, name });
}

export const serviceHandlers: readonly (readonly [number, HandlerEntry])[] = [
  [0x9b, { states: ['ingame'], handle: help }],
  [0xb5, { states: ['ingame'], handle: openChat }],
  [0xb3, { states: ['ingame'], handle: chatAction }],
  [0xb8, { states: ['ingame'], handle: profile }],
  [0x75, { states: ['ingame'], handle: rename }],
];
