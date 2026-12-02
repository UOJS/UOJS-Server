import { PacketWriter } from '@uojs/protocol';

/**
 * 0xDF: the icons the client draws by its status bar for what is on someone
 * for now (a blessing, a curse, a ward), from client 5.0.2b on.
 *
 * An icon is added with its number twice over (each with a 1 that says it is
 * being added), how many seconds it has left for the client to count down
 * (0 for none), a title and a description in the client's own words by
 * number, and what fills the description's blanks: words after a tab, the
 * blanks split by tabs ("10\t5"), little-endian. It is taken away with its
 * number and a 0.
 */
export function addBuff(
  serial: number,
  icon: number,
  title: number,
  secondary: number,
  seconds: number,
  args?: string,
): Buffer {
  const w = new PacketWriter(0xdf);
  w.u32(serial);
  w.u16(icon).u16(1).fill(4);
  w.u16(icon).u16(1).fill(4);
  w.u16(Math.max(0, Math.min(0xffff, Math.floor(seconds)))).fill(3);
  w.u32(title).u32(secondary);
  if (args === undefined) return w.fill(10).finish();
  w.fill(4).u16(1).fill(2);
  w.bytes(Buffer.from(`\t${args}\0`, 'utf16le'));
  return w.u16(1).fill(2).finish();
}

/** 0xDF: an icon taken away. */
export function removeBuff(serial: number, icon: number): Buffer {
  return new PacketWriter(0xdf).u32(serial).u16(icon).u16(0).fill(4).finish();
}
