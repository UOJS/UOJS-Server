import { PacketWriter } from '@uojs/protocol';

/** One line of an object's property list: a cliloc number, and its arguments separated by tabs (a "#1234" argument is itself a cliloc). */
export interface TooltipLine {
  readonly cliloc: number;
  readonly args?: string;
}

/**
 * 0xD6: an object's property list, the text a client shows when the pointer
 * rests on it. The first line is its name. Each line is a cliloc number with
 * its arguments in UTF-16LE, and a zero number ends the list.
 */
export function objectPropertyList(
  serial: number,
  hash: number,
  lines: readonly TooltipLine[],
): Buffer {
  const w = new PacketWriter(0xd6);
  w.u16(1)
    .u32(serial)
    .u8(0)
    .u8(0)
    .u32(hash >>> 0);
  for (const line of lines) {
    w.u32(line.cliloc);
    const args = Buffer.from(line.args ?? '', 'utf16le');
    w.u16(args.length);
    if (args.length > 0) w.bytes(args);
  }
  w.u32(0);
  return w.finish();
}

/** 0xDC: an object's property list revision, so a client knows whether what it has is still current. */
export function propertyListRevision(serial: number, revision: number): Buffer {
  return new PacketWriter(0xdc, 9)
    .u32(serial)
    .u32(revision >>> 0)
    .finish();
}
