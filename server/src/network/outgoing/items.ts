import { PacketWriter, ProtocolChange, supports, type ClientVersion } from '@uojs/protocol';
import type { HouseRecord } from '../../world/houses.ts';
import { shownHueOf, type ItemRecord } from '../../world/item.ts';
import { MobileFlag, type Mobile } from '../../world/mobile.ts';
import { systemMessage } from './world.ts';

/** Packet layouts here were checked against how ClassicUO reads them (PacketHandlers.cs). */

/** 0xF3 for clients from 7.0.0.0, 0x1A before: an item lying in the world. */
export function worldItem(
  item: ItemRecord,
  version: ClientVersion | undefined,
  direction = 0,
): Buffer {
  const place = item.place;
  if (place.kind !== 'world') throw new Error('worldItem needs an item that is in the world');

  if (supports(version, ProtocolChange.worldItemSA)) {
    const w = new PacketWriter(0xf3, supports(version, ProtocolChange.highSeas) ? 26 : 24);
    w.u16(1).u8(0).u32(item.serial).u16(item.itemId).u8(0);
    w.u16(item.amount).u16(item.amount).u16(place.x).u16(place.y).i8(place.z);
    // The byte after the height is a facing, which only a corpse has: the way the body lies.
    w.u8(direction).u16(shownHueOf(item)).u8(0);
    return w.finish();
  }

  // The old packet flags which optional fields follow in the high bits of the fixed ones.
  const hue = shownHueOf(item);
  const w = new PacketWriter(0x1a);
  w.u32(item.serial | 0x80000000)
    .u16(item.itemId & 0x7fff)
    .u16(item.amount);
  w.u16((place.x & 0x7fff) | (direction !== 0 ? 0x8000 : 0)).u16(
    (place.y & 0x3fff) | (hue !== 0 ? 0x8000 : 0),
  );
  if (direction !== 0) w.u8(direction);
  w.i8(place.z);
  if (hue !== 0) w.u16(hue);
  return w.finish();
}

/** A house or other multi: the same packet as a ground item, flagged so the client draws the whole structure, in a colour where it has one (a painted ship). */
export function multiItem(house: HouseRecord, version: ClientVersion | undefined, hue = 0): Buffer {
  if (supports(version, ProtocolChange.worldItemSA)) {
    const w = new PacketWriter(0xf3, supports(version, ProtocolChange.highSeas) ? 26 : 24);
    w.u16(1)
      .u8(2)
      .u32(house.serial)
      .u16(house.multiId)
      .u8(0)
      .u16(1)
      .u16(1)
      .u16(house.x)
      .u16(house.y)
      .i8(house.z);
    return w.u8(0).u16(hue).u8(0).finish();
  }
  const w = new PacketWriter(0x1a);
  w.u32(house.serial)
    .u16(house.multiId | 0x4000)
    .u16(house.x & 0x7fff)
    .u16((house.y & 0x3fff) | (hue !== 0 ? 0x8000 : 0))
    .i8(house.z);
  if (hue !== 0) w.u16(hue);
  return w.finish();
}

/** Something carried aboard a moving ship, where it is after the step. */
export interface Aboard {
  serial: number;
  x: number;
  y: number;
  z: number;
}

/**
 * 0xF6, for clients from 7.0.9.0 (High Seas): a ship moved a step, at a
 * speed (2 slow, 3 at half speed, 4 fast), the way it went and the way it
 * faces (each as the client's directions: 0 north, 2 east, 4 south, 6 west),
 * and where it and everything aboard it is now. The client glides them all
 * there together. An older client knows no such packet, and is told of the
 * ship and of each thing aboard by the packets of before.
 */
export function boatMoving(
  ship: HouseRecord,
  moving: number,
  facing: number,
  speed: number,
  aboard: readonly Aboard[],
): Buffer {
  const w = new PacketWriter(0xf6);
  w.u32(ship.serial)
    .u8(speed)
    .u8(moving & 7)
    .u8(facing & 7)
    .u16(ship.x)
    .u16(ship.y)
    .u16(ship.z & 0xffff);
  w.u16(aboard.length);
  for (const one of aboard)
    w.u32(one.serial)
      .u16(one.x)
      .u16(one.y)
      .u16(one.z & 0xffff);
  return w.finish();
}

/** 0x24: open a container's window. Its contents follow in 0x3C. */
export function containerOpen(
  serial: number,
  gump: number,
  version: ClientVersion | undefined,
): Buffer {
  if (supports(version, ProtocolChange.highSeas)) {
    return new PacketWriter(0x24, 9).u32(serial).u16(gump).u16(0x7d).finish();
  }
  return new PacketWriter(0x24, 7).u32(serial).u16(gump).finish();
}

function writeContained(
  w: PacketWriter,
  item: ItemRecord,
  version: ClientVersion | undefined,
): void {
  const place = item.place;
  if (place.kind !== 'container') throw new Error('item is not in a container');
  w.u32(item.serial).u16(item.itemId).u8(0).u16(item.amount).u16(place.x).u16(place.y);
  if (supports(version, ProtocolChange.dropGridIndex)) w.u8(0);
  w.u32(place.parent).u16(shownHueOf(item));
}

/** 0x3C: everything in a container. */
export function containerContents(
  items: readonly ItemRecord[],
  version: ClientVersion | undefined,
): Buffer {
  const w = new PacketWriter(0x3c);
  w.u16(items.length);
  for (const item of items) writeContained(w, item, version);
  return w.finish();
}

/**
 * What a corpse is wearing, as two packets: 0x3C lists the pieces as the
 * corpse's contents (which is where the client learns their graphics), then
 * 0x89 says which piece goes on which layer, each layer sent one higher and
 * the list ended by a zero.
 */
export function corpseDress(
  corpse: number,
  pieces: readonly { serial: number; itemId: number; hue: number; layer: number }[],
  version: ClientVersion | undefined,
): Buffer[] {
  const contents = new PacketWriter(0x3c);
  contents.u16(pieces.length);
  for (const piece of pieces) {
    contents.u32(piece.serial).u16(piece.itemId).u8(0).u16(1).u16(0).u16(0);
    if (supports(version, ProtocolChange.dropGridIndex)) contents.u8(0);
    contents.u32(corpse).u16(piece.hue);
  }
  const layers = new PacketWriter(0x89);
  layers.u32(corpse);
  for (const piece of pieces) layers.u8(piece.layer + 1).u32(piece.serial);
  layers.u8(0);
  return [contents.finish(), layers.finish()];
}

/** 0x25: one item added to, or changed in, a container. */
export function containerItem(item: ItemRecord, version: ClientVersion | undefined): Buffer {
  const w = new PacketWriter(0x25, supports(version, ProtocolChange.dropGridIndex) ? 21 : 20);
  writeContained(w, item, version);
  return w.finish();
}

/** 0x2E: an item now worn by a mobile. */
export function wornItem(item: ItemRecord): Buffer {
  const place = item.place;
  if (place.kind !== 'equipped') throw new Error('item is not equipped');
  return new PacketWriter(0x2e, 15)
    .u32(item.serial)
    .u16(item.itemId)
    .u8(0)
    .u8(place.layer)
    .u32(place.parent)
    .u16(shownHueOf(item))
    .finish();
}

export const LiftReject = {
  cannotLift: 0,
  outOfRange: 1,
  outOfSight: 2,
  belongsToAnother: 3,
  alreadyHolding: 4,
  inspecific: 5,
} as const;

/** 0x27: the lift was refused; the client puts the item back where it showed it. */
export function liftRejected(reason: number): Buffer {
  return new PacketWriter(0x27, 2).u8(reason).finish();
}

/** 0x29: the drop or equip went through; the client lets go of the item. */
export function dropAccepted(): Buffer {
  return new PacketWriter(0x29, 1).finish();
}

/** 0x88: open a mobile's paperdoll. `own` lets the viewer drag items off it. */
/** 0x88: a paperdoll, with what it calls its wearer: their name, or their title as fame and karma make it. */
export function paperdoll(mobile: Mobile, own: boolean, title: string = mobile.name): Buffer {
  const flags = (mobile.warMode ? 0x01 : 0) | (own ? 0x02 : 0);
  return new PacketWriter(0x88, 66).u32(mobile.serial).ascii(title, 60).u8(flags).finish();
}

export const MessageType = {
  regular: 0,
  /** Something done, not said: the client's ":" and its "*words*". */
  emote: 2,
  label: 6,
  whisper: 8,
  yell: 9,
  /** Speech to one's guild, and to one's alliance: the client's "\" and "|". */
  guild: 13,
  alliance: 14,
} as const;

export interface Message {
  serial: number;
  graphic: number;
  type: number;
  hue: number;
  font: number;
  language: string;
  name: string;
  text: string;
}

/** 0xAE: speech or a label, in Unicode. */
export function unicodeMessage(m: Message): Buffer {
  const w = new PacketWriter(0xae);
  w.u32(m.serial).u16(m.graphic).u8(m.type).u16(m.hue).u16(m.font);
  w.ascii(m.language, 4).ascii(m.name, 30).unicodeNull(m.text);
  return w.finish();
}

/**
 * 0xC1: a message whose words are the client's own, by number in its string
 * table, so it reads in the player's language. With a serial it appears over
 * that mobile; without, in the journal like any system message. `args` fills
 * the blanks in strings that have them.
 */
export function clilocMessage(cliloc: number, hue = 0x3b2, serial = 0xffffffff, args = ''): Buffer {
  const w = new PacketWriter(0xc1);
  w.u32(serial).u16(0xffff).u8(MessageType.regular).u16(hue).u16(3).u32(cliloc).ascii('System', 30);
  // The arguments are the one little-endian string in the protocol.
  for (const char of args) w.u8(char.charCodeAt(0) & 0xff).u8(char.charCodeAt(0) >> 8);
  return w.u16(0).finish();
}

/**
 * A refusal as it is sent to the one refused. A rule of the shard's (`world.forbidden`) answers in
 * plain words, or in the client's own as "#" and the number of its line, with what fills the
 * line's blanks after a tab; "#" alone refuses without a word, and nothing is sent (undefined).
 */
export function refusal(text: string): Buffer | undefined {
  const numbered = /^#(\d*)(?:	([\s\S]*))?$/.exec(text);
  if (!numbered) return systemMessage(text);
  return numbered[1]
    ? clilocMessage(Number(numbered[1]), 0x3b2, 0xffffffff, numbered[2] ?? '')
    : undefined;
}

/** Tells someone why they were refused (`refusal`), if there is anything to tell and anyone to tell it to. */
export function tellRefusal(
  client: { send(packet: Buffer): void } | undefined,
  text: string,
): void {
  const packet = refusal(text);
  if (packet) client?.send(packet);
}

/** 0x17: turns a mobile's health bar green for poison (level above 0) or back. */
export function healthBarPoison(serial: number, level: number): Buffer {
  return new PacketWriter(0x17).u32(serial).u16(1).u16(1).u8(level).finish();
}

/** 0xBF sub 0x19: whether a creature is dead though it stays (a bonded pet's ghost); the client draws it so. */
export function bondedStatus(serial: number, dead: boolean): Buffer {
  return new PacketWriter(0xbf)
    .u16(0x19)
    .u8(0)
    .u32(serial)
    .u8(dead ? 1 : 0)
    .finish();
}

/** 0x17 again, for the yellow bar: someone mortally wounded, who cannot be healed for now. */
export function healthBarYellow(serial: number, on: boolean): Buffer {
  return new PacketWriter(0x17)
    .u32(serial)
    .u16(1)
    .u16(2)
    .u8(on ? 1 : 0)
    .finish();
}

/**
 * 0x90, or 0xF5 for clients that know which facet a map is of: a map item
 * opened, showing a stretch of the world (from one corner to the other) at
 * so many pixels across and down.
 */
export function mapDetails(
  serial: number,
  bounds: readonly [x1: number, y1: number, x2: number, y2: number],
  width: number,
  height: number,
  facet: number,
  version: ClientVersion | undefined,
): Buffer {
  const facetToo = supports(version, ProtocolChange.mapFacet);
  const w = new PacketWriter(facetToo ? 0xf5 : 0x90, facetToo ? 21 : 19);
  w.u32(serial)
    .u16(0x139d)
    .u16(bounds[0])
    .u16(bounds[1])
    .u16(bounds[2])
    .u16(bounds[3])
    .u16(width)
    .u16(height);
  if (facetToo) w.u16(facet);
  return w.finish();
}

/** 0x56: something done to an open map's pins (1 add, 5 show the map, 7 whether it may be drawn on). */
export function mapCommand(
  serial: number,
  command: number,
  number: number,
  x: number,
  y: number,
): Buffer {
  return new PacketWriter(0x56, 11).u32(serial).u8(command).u8(number).u16(x).u16(y).finish();
}

/** 0xBF 0x21: the client's chosen weapon special move is let go, and its icon goes dark. */
export function clearWeaponAbility(): Buffer {
  return new PacketWriter(0xbf).u16(0x21).finish();
}

/**
 * 0xBF 0x25: lights or darkens the icon of a Bushido or Ninjitsu ability the
 * client shows (ServUO's ToggleSpecialAbility), by its spell number from 1
 * (401 Honorable Execution, 501 Focus Attack): lit while it is the move
 * readied, or the stance held.
 */
export function toggleSpecialAbility(spell: number, active: boolean): Buffer {
  return new PacketWriter(0xbf)
    .u16(0x25)
    .u16(spell)
    .u8(active ? 1 : 0)
    .finish();
}

/** How fast the client lets its player move (0xBF 0x26): see `speedControl`. */
export const SpeedMode = {
  /** As their legs, or their mount, allow. */
  normal: 0,
  /** On foot as fast as a rider: an animal form's speed. */
  mount: 1,
  /** At a walk, never a run. */
  walk: 2,
  /** As fast as a rider, but never at a run. */
  walkFast: 3,
} as const;
export type SpeedMode = (typeof SpeedMode)[keyof typeof SpeedMode];

/** 0xBF 0x26: how fast the client lets its player move (ServUO's SpeedControl). */
export function speedControl(mode: SpeedMode): Buffer {
  return new PacketWriter(0xbf).u16(0x26).u8(mode).finish();
}

/**
 * 0x3C for a spellbook: one made-up item per spell, whose amount is the
 * spell's number. This is the form every client reads; newer ones also have a
 * compact form, which nothing requires.
 */
export function spellbookContents(
  book: number,
  spells: readonly number[],
  version: ClientVersion | undefined,
): Buffer {
  const w = new PacketWriter(0x3c);
  w.u16(spells.length);
  for (const spell of spells) {
    w.u32(0x7fffffff - (spell - 1))
      .u16(0)
      .u8(0)
      .u16(spell)
      .u16(0)
      .u16(0);
    if (supports(version, ProtocolChange.dropGridIndex)) w.u8(0);
    w.u32(book).u16(0);
  }
  return w.finish();
}

/**
 * 0xBF 0x1B: a spellbook's contents as one set of bits (ServUO's
 * NewSpellbookContent), for clients from 4.0.0a on: the book, its graphic,
 * the number of its school's first spell, and the set, its lowest byte
 * first, bit 0 the first spell. ServUO sends it where tooltips are on (Age
 * of Shadows on); a client reads the spells of a book other than a mage's
 * (Necromancy, Chivalry, Bushido, Ninjitsu) only from this, as ClassicUO
 * counts each spell of the other form from 1 within its book.
 */
export function spellbookContentBits(
  book: number,
  graphic: number,
  first: number,
  spells: bigint,
): Buffer {
  const w = new PacketWriter(0xbf).u16(0x1b).u16(1).u32(book).u16(graphic).u16(first);
  for (let i = 0n; i < 8n; i++) w.u8(Number((spells >> (i * 8n)) & 0xffn));
  return w.finish();
}

/**
 * What the client shows over a piece of equipment as it is clicked before Age of Shadows (0xBF sub 0x10, the
 * equipment info): its name by number, then "crafted by" its maker, "Unidentified", and each of its properties
 * by number, with its charges where it counts any (a wand's; -1, none shown, otherwise). The client puts them together, with brackets.
 */
export interface EquipmentInfo {
  name: number;
  crafter?: string;
  unidentified?: boolean;
  attributes?: readonly { cliloc: number; charges?: number }[];
}

/** 0xBF sub 0x10: a piece of equipment's name and properties, shown over it (`EquipmentInfo`). */
export function equipmentInfo(serial: number, info: EquipmentInfo): Buffer {
  const w = new PacketWriter(0xbf).u16(0x10).u32(serial).u32(info.name);
  if (info.crafter !== undefined) {
    // An ASCII name, as long as it is: the client reads the length first.
    const name = info.crafter.replace(/[^ -~]/g, '?').slice(0, 255);
    w.i32(-3).u16(name.length).ascii(name, name.length);
  }
  if (info.unidentified) w.i32(-4);
  for (const one of info.attributes ?? []) w.u32(one.cliloc).i16(one.charges ?? -1);
  return w.i32(-1).finish();
}

/** 0xC1: a label whose text the client looks up by cliloc number, here used for item names. */
export function clilocLabel(serial: number, graphic: number, cliloc: number): Buffer {
  const w = new PacketWriter(0xc1);
  w.u32(serial).u16(graphic).u8(MessageType.label).u16(0x3b2).u16(3).u32(cliloc).fill(30).u16(0);
  return w.finish();
}

export { MobileFlag };
