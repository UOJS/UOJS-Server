import { PacketWriter, ProtocolChange, supports, type ClientVersion } from '@uojs/protocol';

/** Packet layouts here were checked against how ClassicUO reads them (PacketHandlers.cs). */

export const CursorKind = { object: 0, location: 1 } as const;
export const CursorMood = { neutral: 0, harmful: 1, helpful: 2, cancel: 3 } as const;

/** 0x6C: ask the client to pick a target. The client answers with the same packet, filled in. */
/** 0x99: a cursor that shows a house's outline where it would stand, by its multi and how far its centre lies from the cursor. 30 bytes from High Seas on. */
export function multiCursor(
  id: number,
  multi: number,
  offset: { x: number; y: number; z: number },
  version: ClientVersion | undefined,
): Buffer {
  const w = new PacketWriter(0x99, supports(version, ProtocolChange.highSeas) ? 30 : 26);
  w.u8(1).u32(id).u8(0);
  // Nothing more until the multi, at the eighteenth byte.
  for (let i = 0; i < 11; i++) w.u8(0);
  return w
    .u16(multi)
    .u16(offset.x & 0xffff)
    .u16(offset.y & 0xffff)
    .u16(offset.z & 0xffff)
    .finish();
}

export function targetCursor(kind: number, id: number, mood: number): Buffer {
  return new PacketWriter(0x6c, 19).u8(kind).u32(id).u8(mood).finish();
}

export const EffectKind = { moving: 0, lightning: 1, fixedLocation: 2, fixedOnObject: 3 } as const;

export interface Effect {
  kind: number;
  source: number;
  target: number;
  graphic: number;
  from: { x: number; y: number; z: number };
  to: { x: number; y: number; z: number };
  speed: number;
  duration: number;
  explodes?: boolean;
  /** For a moving effect: it keeps the direction its art faces, and does not turn to where it flies. */
  fixedDirection?: boolean;
  /** Its hue, and how it is blended with what lies behind it (`EffectBlend`): sent as 0xC0 where either is given. */
  hue?: number;
  blend?: number;
}

/**
 * How the client blends an effect with what lies behind it (ClassicUO's
 * GraphicEffectBlendMode): it reads the number sent modulo 7, so there is no
 * eighth.
 */
export const EffectBlend = {
  normal: 0,
  darken: 1,
  lighten: 2,
  lightenMore: 3,
  lightenLess: 4,
  halfTransparent: 5,
  shadow: 6,
} as const;

/** 0x70: a graphical effect: something flying from one place to another, or playing on the spot; 0xC0 where it is hued or blended. */
export function graphicEffect(e: Effect): Buffer {
  // 0xC0, the hued effect: the same, with its hue and blending after.
  const hued = (e.hue ?? 0) !== 0 || (e.blend ?? 0) !== 0;
  const w = new PacketWriter(hued ? 0xc0 : 0x70, hued ? 36 : 28);
  w.u8(e.kind).u32(e.source).u32(e.target).u16(e.graphic);
  w.u16(e.from.x).u16(e.from.y).i8(e.from.z).u16(e.to.x).u16(e.to.y).i8(e.to.z);
  w.u8(e.speed)
    .u8(e.duration)
    .u16(0)
    .u8(e.fixedDirection ? 1 : 0)
    .u8(e.explodes ? 1 : 0);
  if (hued) w.u32(e.hue ?? 0).u32(e.blend ?? 0);
  return w.finish();
}

/** 0x54: a sound heard from a place. */
export function sound(id: number, at: { x: number; y: number; z: number }): Buffer {
  return new PacketWriter(0x54, 12).u8(1).u16(id).u16(0).u16(at.x).u16(at.y).i16(at.z).finish();
}

/**
 * 0x6D: a piece of the client's music played to one player (its number in the
 * client's list, as a region's music is), or with none the music stopped (0x1FFF).
 */
export function music(song: number | undefined): Buffer {
  return new PacketWriter(0x6d, 3).u16(song ?? 0x1fff).finish();
}

/** 0xBF 0x04: closes the windows of a kind (by the gump's type number) on the client, as if no button had been pressed. */
export function closeGumpPacket(typeId: number): Buffer {
  return new PacketWriter(0xbf).u16(0x04).u32(typeId).u32(0).finish();
}

/**
 * 0xBF 0x2A: the client's own window for choosing a race's looks (Mondain's
 * Legacy's heritage): for a woman or a man, and of which race, by the
 * client's number, one more than the race's (1 human, 2 elf, 3 gargoyle);
 * 0xFF closes it. The client answers with 0xBF 0x2A, the looks chosen.
 */
export function raceChangeWindow(female: boolean, race: number): Buffer {
  return new PacketWriter(0xbf)
    .u16(0x2a)
    .u8(female ? 1 : 0)
    .u8(race & 0xff)
    .finish();
}

/**
 * 0xB0: a gump, which is a window the server lays out. `layout` is a list of
 * commands in the client's gump language; `lines` are the strings those
 * commands refer to by number.
 */
export function gump(
  serial: number,
  typeId: number,
  x: number,
  y: number,
  layout: string,
  lines: readonly string[],
): Buffer {
  const w = new PacketWriter(0xb0);
  w.u32(serial)
    .u32(typeId)
    .u32(x)
    .u32(y)
    .u16(layout.length)
    .ascii(layout, layout.length)
    .u16(lines.length);
  for (const line of lines) {
    w.u16(line.length);
    for (let i = 0; i < line.length; i++) w.u16(line.charCodeAt(i));
  }
  return w.finish();
}
