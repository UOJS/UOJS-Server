import { PacketWriter, ProtocolChange, supports, type ClientVersion } from '@uojs/protocol';

/** Builders for the client-to-server packets this client sends. */

export const RUNNING = 0x80;

/** 0xEF: connection seed and client version, first thing sent to the login server. */
export function loginSeed(seed: number, version: ClientVersion): Buffer {
  const w = new PacketWriter(0xef, 21);
  w.u32(seed).u32(version.major).u32(version.minor).u32(version.revision).u32(version.patch);
  return w.finish();
}

/** The bare 4-byte seed that opens the game server connection. */
export function gameSeed(key: number): Buffer {
  const seed = Buffer.alloc(4);
  seed.writeUInt32BE(key);
  return seed;
}

/** 0x80 */
export function accountLogin(account: string, password: string): Buffer {
  return new PacketWriter(0x80, 62).ascii(account, 30).ascii(password, 30).finish();
}

/** 0xA0 */
export function selectServer(index: number): Buffer {
  return new PacketWriter(0xa0, 3).u16(index).finish();
}

/** 0x91 */
export function gameLogin(key: number, account: string, password: string): Buffer {
  return new PacketWriter(0x91, 65).u32(key).ascii(account, 30).ascii(password, 30).finish();
}

export interface NewCharacter {
  name: string;
  cityIndex?: number;
  female?: boolean;
  /**
   * The three stats, each 10 to 60. Left out, they are a real client's own: 80 points among them
   * where it chooses three starting skills, 90 where it chooses four. The server gives ten of
   * each to a character whose stats come to anything else.
   */
  str?: number;
  dex?: number;
  int?: number;
  skinHue?: number;
  /**
   * Starting skills as [skill number, points]: three before 7.0.16.0 and four from it, no skill
   * twice, none over 50, coming to 100 points among three and 120 among four, as a real client's
   * do. The server gives no skill at all to a choice that is not so. Left out, none are asked for.
   */
  skills?: readonly (readonly [number, number])[];
  /**
   * The profession chosen: 0 advanced (the default), 1 warrior, 2 mage, 3 blacksmith, 4 necromancer,
   * 5 paladin, 6 samurai, 7 ninja. A profession the shard's era has takes the server's own stats and
   * skills in place of `str`, `dex`, `int` and `skills`: from the necromancer on always, and the
   * warrior, mage and blacksmith where four starting skills are chosen (7.0.16.0 on). What is said
   * above of stats and skills not so being refused is for the rest.
   */
  profession?: number;
  /** The race asked for: a human (the default), an elf or a gargoyle. */
  race?: 'human' | 'elf' | 'gargoyle';
  hair?: { graphic: number; hue?: number };
  beard?: { graphic: number; hue?: number };
  shirtHue?: number;
  pantsHue?: number;
}

const RACE_BASE = { human: 2, elf: 4, gargoyle: 6 } as const;

/** 0xF8 from 7.0.16.0 (four starting skills), 0x00 before (three). */
export function createCharacter(character: NewCharacter, version: ClientVersion): Buffer {
  const fourSkills = supports(version, ProtocolChange.fourSkillCreation);
  const w = fourSkills ? new PacketWriter(0xf8, 106) : new PacketWriter(0x00, 104);
  w.u32(0xedededed).u32(0xffffffff).u8(0).ascii(character.name, 30);
  w.fill(2 + 4 + 8); // unknown, client flags, unknown
  w.u8(character.profession ?? 0);
  w.fill(15);
  // The sex and race: 2 and 3 a human man and woman, 4 and 5 an elf, 6 and 7 a gargoyle.
  w.u8(RACE_BASE[character.race ?? 'human'] + (character.female ? 1 : 0));
  w.u8(character.str ?? 45)
    .u8(character.dex ?? (fourSkills ? 35 : 25))
    .u8(character.int ?? 10);
  for (let i = 0; i < (fourSkills ? 4 : 3); i++) {
    const [id, points] = character.skills?.[i] ?? [0, 0];
    w.u8(id).u8(points);
  }
  w.u16(character.skinHue ?? 0x83ea);
  w.u16(character.hair?.graphic ?? 0).u16(character.hair?.hue ?? 0);
  w.u16(character.beard?.graphic ?? 0).u16(character.beard?.hue ?? 0);
  w.fill(1);
  w.u8(character.cityIndex ?? 0);
  w.fill(4 + 4); // the slot, and the client's address
  w.u16(character.shirtHue ?? 0).u16(character.pantsHue ?? 0);
  return w.finish();
}

/** 0x5D */
export function playCharacter(slot: number, name: string): Buffer {
  return new PacketWriter(0x5d, 73)
    .u32(0xedededed)
    .ascii(name, 30)
    .fill(2 + 4 + 4 + 4 + 16)
    .u32(slot)
    .finish();
}

/** 0x83 */
export function deleteCharacter(slot: number): Buffer {
  return new PacketWriter(0x83, 39).fill(30).u32(slot).finish();
}

/** 0x02: walk, run or turn. */
export function walkRequest(direction: number, sequence: number, run: boolean): Buffer {
  return new PacketWriter(0x02, 7)
    .u8((direction & 7) | (run ? RUNNING : 0))
    .u8(sequence)
    .u32(0)
    .finish();
}

/** 0x22: ask the server for our real position. */
export function resyncRequest(): Buffer {
  return new PacketWriter(0x22, 3).finish();
}

/** 0x73 */
export function ping(sequence: number): Buffer {
  return new PacketWriter(0x73, 2).u8(sequence).finish();
}

/** 0xD7 0x19: choose a weapon's special move by its number (0 lets the chosen one go). */
export function specialMove(serial: number, index: number): Buffer {
  return new PacketWriter(0xd7).u32(serial).u16(0x19).u8(0).u32(index).finish();
}

/** 0xBF 0x09 and 0x0A: the Disarm and StunPunch macros, of the eras before Age of Shadows. */
export function wrestlingMove(move: 'stun' | 'disarm'): Buffer {
  return new PacketWriter(0xbf).u16(move === 'disarm' ? 0x09 : 0x0a).finish();
}

/** 0x72 */
export function warMode(enabled: boolean): Buffer {
  return new PacketWriter(0x72, 5)
    .u8(enabled ? 1 : 0)
    .u8(0)
    .u8(0x32)
    .u8(0)
    .finish();
}

/** 0x06: use an item or open a mobile's paperdoll. */
export function doubleClick(serial: number): Buffer {
  return new PacketWriter(0x06, 5).u32(serial).finish();
}

/** 0x3B: what to buy from a vendor's shop window: the display item's serial and how many, per line. */
export function buyRequest(
  vendor: number,
  lines: readonly { serial: number; amount: number }[],
): Buffer {
  const w = new PacketWriter(0x3b);
  w.u32(vendor).u8(lines.length > 0 ? 0x02 : 0x00);
  for (const line of lines) w.u8(0x1a).u32(line.serial).u16(line.amount);
  return w.finish();
}

/** 0x9F: what to sell to a vendor: item serial and how many, per line. */
export function sellRequest(
  vendor: number,
  lines: readonly { serial: number; amount: number }[],
): Buffer {
  const w = new PacketWriter(0x9f);
  w.u32(vendor).u16(lines.length);
  for (const line of lines) w.u32(line.serial).u16(line.amount);
  return w.finish();
}

/** 0xBF sub 0x13: ask what can be done with something, as a click does when the server has context menus. */
export function menuRequest(serial: number): Buffer {
  return new PacketWriter(0xbf).u16(0x13).u32(serial).finish();
}

/** 0xBF sub 0x15: pick an entry from a context menu by its position. */
export function menuChoice(serial: number, index: number): Buffer {
  return new PacketWriter(0xbf).u16(0x15).u32(serial).u16(index).finish();
}

/** 0x12 type 0x24: use a skill from the skill list. The text is the skill's number, a space and a zero. */
export function useSkill(skill: number): Buffer {
  return new PacketWriter(0x12).u8(0x24).asciiNull(`${skill} 0`).finish();
}

/** 0xBF 0x2C: use an item on a target in one go, which is how the client's bandage keys work. */
export function useItemOn(item: number, target: number): Buffer {
  return new PacketWriter(0xbf).u16(0x2c).u32(item).u32(target).finish();
}

/** 0x09: look at something. */
export function singleClick(serial: number): Buffer {
  return new PacketWriter(0x09, 5).u32(serial).finish();
}

/** 0x07: pick up `amount` of an item. */
export function liftRequest(serial: number, amount: number): Buffer {
  return new PacketWriter(0x07, 7).u32(serial).u16(amount).finish();
}

export const NO_CONTAINER = 0xffffffff;

/** 0x08: drop the held item on the ground (container NO_CONTAINER) or into a container. */
export function dropRequest(
  serial: number,
  x: number,
  y: number,
  z: number,
  container: number,
  version: ClientVersion,
): Buffer {
  const grid = supports(version, ProtocolChange.dropGridIndex);
  const w = new PacketWriter(0x08, grid ? 15 : 14);
  w.u32(serial).u16(x).u16(y).i8(z);
  if (grid) w.u8(0);
  return w.u32(container).finish();
}

/** 0x13: wear the held item. */
export function equipRequest(serial: number, layer: number, mobile: number): Buffer {
  return new PacketWriter(0x13, 10).u32(serial).u8(layer).u32(mobile).finish();
}

/**
 * 0xAD: speech. With `keywords` the packet takes the encoded form a real client
 * uses when it recognises words: keyword numbers packed 12 bits each, then UTF-8 text.
 */
export function speech(text: string, type = 0, hue = 0x34, keywords?: readonly number[]): Buffer {
  const w = new PacketWriter(0xad);
  w.u8(keywords ? type | 0xc0 : type)
    .u16(hue)
    .u16(3)
    .ascii('ENU', 4);
  if (!keywords) return w.unicodeNull(text).finish();

  let bits = 0;
  let bitCount = 0;
  for (const value of [keywords.length, ...keywords]) {
    bits = (bits << 12) | (value & 0xfff);
    bitCount += 12;
    while (bitCount >= 8) {
      bitCount -= 8;
      w.u8((bits >> bitCount) & 0xff);
    }
    bits &= (1 << bitCount) - 1;
  }
  if (bitCount > 0) w.u8((bits << (8 - bitCount)) & 0xff);
  for (const byte of Buffer.from(text, 'utf8')) w.u8(byte);
  return w.u8(0).finish();
}

/** 0x34: ask for a mobile's status bar. */
export function statusRequest(serial: number): Buffer {
  return new PacketWriter(0x34, 10).u32(0xedededed).u8(4).u32(serial).finish();
}

/** 0x05: attack a mobile. */
export function attackRequest(serial: number): Buffer {
  return new PacketWriter(0x05, 5).u32(serial).finish();
}

/** 0x34: ask for our own skill list. */
export function skillsRequest(serial: number): Buffer {
  return new PacketWriter(0x34, 10).u32(0xedededed).u8(5).u32(serial).finish();
}

/** 0x3A: set a skill to rise (0), fall (1) or stay locked (2). */
export function skillLock(id: number, lock: number): Buffer {
  return new PacketWriter(0x3a).u16(id).u8(lock).finish();
}

/** 0xBF sub 0x1C: cast a spell by its number (counted from 1). */
export function castSpell(spell: number): Buffer {
  return new PacketWriter(0xbf).u16(0x1c).u16(0x02).u16(spell).finish();
}

/** 0x6C: answer a targeting cursor with an object, a spot on the ground, or a cancel. */
export function targetReply(
  kind: number,
  id: number,
  serial: number,
  x: number,
  y: number,
  z: number,
): Buffer {
  return new PacketWriter(0x6c, 19)
    .u8(kind)
    .u32(id)
    .u8(0)
    .u32(serial)
    .u16(x)
    .u16(y)
    .u8(0)
    .i8(z)
    .u16(0)
    .finish();
}

/** 0xB1: press a button on a gump (0 closes it). */
export function gumpReply(
  serial: number,
  typeId: number,
  button: number,
  text: Readonly<Record<number, string>> = {},
  switches: readonly number[] = [],
): Buffer {
  const w = new PacketWriter(0xb1).u32(serial).u32(typeId).u32(button).u32(switches.length);
  // The boxes that are ticked, by number.
  for (const id of switches) w.u32(id);
  // What was typed into each box, by the box's number.
  const entries = Object.entries(text);
  w.u32(entries.length);
  for (const [id, value] of entries) {
    w.u16(Number(id)).u16(value.length);
    for (let i = 0; i < value.length; i++) w.u16(value.charCodeAt(i));
  }
  return w.finish();
}

/** 0xD6: asks for the tooltips of so many things at once, by serial, as a client does when the pointer rests on them. */
export function tooltipRequest(serials: readonly number[]): Buffer {
  const w = new PacketWriter(0xd6);
  for (const serial of serials.slice(0, 15)) w.u32(serial);
  return w.finish();
}

/**
 * 0x6F: something done at a secure trade's window, named by our own box in
 * it: the window closed (1), our box ticked or unticked (2, with a 1 or a
 * 0), or gold and platinum offered from the account (3, with each).
 */
export function secureTrade(action: number, box: number, ...values: readonly number[]): Buffer {
  const w = new PacketWriter(0x6f).u8(action).u32(box);
  for (const value of values) w.u32(value);
  return w.finish();
}

/**
 * 0xC2: the answer to a prompt, with the serial and the id the server gave:
 * what was typed, in little-endian UTF-16 after the client's language, or
 * with no text the prompt put away unanswered.
 */
export function promptReply(serial: number, id: number, text: string | undefined): Buffer {
  const w = new PacketWriter(0xc2).u32(serial).u32(id);
  w.u32(text === undefined ? 0 : 1).ascii('ENU', 4);
  return w.bytes(Buffer.from(text ?? '', 'utf16le')).finish();
}

/** 0x95: the colour picked in the hue picker, with the id and the graphic the server opened it with. */
export function hueReply(id: number, graphic: number, hue: number): Buffer {
  return new PacketWriter(0x95, 9).u32(id).u16(graphic).u16(hue).finish();
}

/** 0xD4: a book's cover rewritten: its title and its author, each with its length before it and a NUL after. */
export function bookCover(serial: number, title: string, author: string): Buffer {
  const [t, a] = [Buffer.from(title, 'utf8'), Buffer.from(author, 'utf8')];
  const w = new PacketWriter(0xd4).u32(serial).u8(0).u8(0).u16(0);
  w.u16(t.length + 1)
    .bytes(t)
    .u8(0);
  return w
    .u16(a.length + 1)
    .bytes(a)
    .u8(0)
    .finish();
}

/** 0x66: pages of a book written (each with its lines), or, for a page with no `lines`, asked for. Pages count from 1. */
export function bookPages(
  serial: number,
  pages: readonly { page: number; lines?: readonly string[] }[],
): Buffer {
  const w = new PacketWriter(0x66).u32(serial).u16(pages.length);
  for (const { page, lines } of pages) {
    w.u16(page).u16(lines ? lines.length : 0xffff);
    for (const line of lines ?? []) w.bytes(Buffer.from(line, 'utf8')).u8(0);
  }
  return w.finish();
}

/** 0x71: a bulletin board's message asked for whole (3) or as its line in the list (4), or taken down (6). */
export function boardRequest(action: 3 | 4 | 6, board: number, message: number): Buffer {
  return new PacketWriter(0x71).u8(action).u32(board).u32(message).finish();
}

/** 0x71, 5: a message posted to a bulletin board, in answer to another (`thread`) or to none (0). */
export function boardPost(
  board: number,
  thread: number,
  subject: string,
  lines: readonly string[],
): Buffer {
  const w = new PacketWriter(0x71).u8(5).u32(board).u32(thread);
  const counted = (text: string): void => {
    const bytes = Buffer.from(text, 'utf8').subarray(0, 254);
    w.u8(bytes.length + 1)
      .bytes(bytes)
      .u8(0);
  };
  counted(subject);
  w.u8(lines.length);
  for (const line of lines) counted(line);
  return w.finish();
}

/** 0xB5: the Chat button, with the name the client offers (30 characters at most). */
export function chatOpen(name: string): Buffer {
  const w = new PacketWriter(0xb5, 64).u8(0);
  for (let i = 0; i < name.length && i < 30; i++) w.u16(name.charCodeAt(i));
  return w.finish();
}

/** 0xB3: something done in the chat window: the client's language, the action's number and what goes with it. */
export function chatAction(action: number, param = '', language = 'ENU'): Buffer {
  return new PacketWriter(0xb3).ascii(language, 4).u16(action).unicodeNull(param).finish();
}

/** 0xB8: a profile asked for, or with `text` written. */
export function profileRequest(serial: number, text?: string): Buffer {
  const w = new PacketWriter(0xb8).u8(text === undefined ? 0 : 1).u32(serial);
  if (text === undefined) return w.finish();
  w.u16(1).u16(text.length);
  for (let i = 0; i < text.length; i++) w.u16(text.charCodeAt(i));
  return w.finish();
}

/** 0xBF sub 0x1E: ask for the design of a house built to its owner's, on being told a revision we do not have. */
export function designRequest(house: number): Buffer {
  return new PacketWriter(0xbf).u16(0x1e).u32(house).finish();
}
