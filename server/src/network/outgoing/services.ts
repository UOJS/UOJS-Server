import { PacketWriter } from '@uojs/protocol';

/**
 * What the server sends the client's own windows that a script's system
 * answers: a paperdoll's profile (0xB8) and the chat window (0xB2). Layouts
 * are ServUO's (Packets.cs DisplayProfile, Chat/Packets.cs
 * ChatMessagePacket), checked against what ClassicUO reads
 * (PacketHandlers.cs CharacterProfile and ChatMessage).
 */

/**
 * 0xB8: a profile: whose (0 for one the viewer may not write in), the title
 * at its head in single bytes, then the line at its foot and the profile
 * itself in UTF-16, each to a NUL.
 */
export function profile(serial: number, header: string, body: string, footer: string): Buffer {
  return new PacketWriter(0xb8)
    .u32(serial)
    .asciiNull(header)
    .unicodeNull(footer)
    .unicodeNull(body)
    .finish();
}

/**
 * 0xB2: a line or an order for the chat window: by the client's number for
 * it (ServUO's ChatCommand, or a message of the client's chat list), the
 * language of whoever it is from (four bytes, nothing for the server), and
 * two strings in UTF-16, each to a NUL.
 */
export function chatMessage(number: number, param1 = '', param2 = '', language = ''): Buffer {
  const lang = Buffer.alloc(4);
  lang.write(language.slice(0, 4), 'latin1');
  return new PacketWriter(0xb2)
    .u16(number)
    .bytes(lang)
    .unicodeNull(param1)
    .unicodeNull(param2)
    .finish();
}

/**
 * 0xA5: opens a page in the player's own web browser, its address in single
 * bytes to a NUL (ServUO's LaunchBrowser). Only an
 * http or https address is sent, of printable characters, and at most 255 of
 * them.
 */
export function openBrowser(url: string): Buffer | undefined {
  if (!/^https?:\/\/[\x21-\x7e]+$/.test(url) || url.length > 255) return undefined;
  return new PacketWriter(0xa5).asciiNull(url).finish();
}
