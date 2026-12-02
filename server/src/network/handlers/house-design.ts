import type { PacketReader } from '@uojs/protocol';
import { UPDATE_RANGE } from '../../world/world.ts';
import type { Connection } from '../connection.ts';
import { houseDesign } from '../outgoing/house-design.ts';

/**
 * The design tool of a house built to its owner's design (Age of Shadows):
 * the commands the client sends from it, wrapped in 0xD7, and its asking for
 * a house's design (0xBF 0x1E). What each command does is the "house-design"
 * system's (server/scripts/game/housing/house-design.ts); here they are only
 * read, as ServUO's EncodedReader reads them: each number a zero byte and
 * then four bytes.
 *
 *   0x02 back up the design      0x03 restore the backup     0x04 commit
 *   0x05 delete a piece (graphic, x, y, z)                    0x06 build a piece (graphic, x, y)
 *   0x0C close the tool          0x0D stairs (multi, x, y)    0x0E send the design again
 *   0x10 clear to the foundation 0x12 go to a floor (level)   0x13 roof (graphic, x, y, z)
 *   0x14 delete a roof (graphic, x, y, z)                     0x1A revert to the house as it stands
 *   0x0A and 0x0F the client sends; ServUO does nothing with them either.
 */
export const DESIGN_COMMANDS: ReadonlySet<number> = new Set([
  0x02, 0x03, 0x04, 0x05, 0x06, 0x0a, 0x0c, 0x0d, 0x0e, 0x0f, 0x10, 0x12, 0x13, 0x14, 0x1a,
]);

interface DesignService {
  command?(who: unknown, command: number, numbers: readonly number[]): void;
  /** Answers a client asking for a house's design: true if it has (the house's designer is shown the design being worked on). */
  query?(who: unknown, house: number): boolean;
}

export function designCommand(conn: Connection, command: number, reader: PacketReader): void {
  const mobile = conn.mobile;
  if (!mobile) return;
  const numbers: number[] = [];
  while (reader.remaining >= 5 && numbers.length < 8) {
    if (reader.u8() !== 0) break;
    numbers.push(reader.i32());
  }
  const service = conn.ctx.world.services.get('house-design') as DesignService | undefined;
  service?.command?.(conn.ctx.scripts.being(mobile), command, numbers);
}

/** 0xBF 0x1E: a client asking for a house's design, having been told a revision it does not have. */
export function designQuery(conn: Connection, serial: number): void {
  const mobile = conn.mobile;
  if (!mobile) return;
  const service = conn.ctx.world.services.get('house-design') as DesignService | undefined;
  if (service?.query?.(conn.ctx.scripts.being(mobile), serial)) return;
  const house = conn.ctx.world.houses.get(serial);
  const design = conn.ctx.houses.designOf(serial);
  const def = conn.ctx.world.multis?.get(house?.multiId ?? -1);
  if (!house || !design || !def || house.map !== mobile.map) return;
  if (Math.max(Math.abs(house.x - mobile.x), Math.abs(house.y - mobile.y)) > UPDATE_RANGE * 2)
    return;
  const tileData = conn.ctx.world.tileData;
  conn.send(
    houseDesign(
      serial,
      design.revision,
      design.pieces,
      { minX: def.minX, minY: def.minY, maxX: def.maxX, maxY: def.maxY + 1 },
      (id) => (tileData?.itemHeight(id) ?? 0) <= 0,
      false,
    ),
  );
}
