import type { PacketReader } from '@uojs/protocol';
import type { TradeLine } from '../../../scripts/game/engines/trade.ts';
import { ProtocolError, type Connection, type HandlerEntry } from '../connection.ts';

/** More lines than any shop window can hold; a packet claiming more is not from a real client. */
const MAX_LINES = 250;

/** 0x3B: what the player chose in a vendor's shop window. Each line is the display item's serial and how many. */
function buyRequest(conn: Connection, reader: PacketReader): void {
  if (!conn.mobile) throw new ProtocolError('no character in the world');
  const vendor = reader.u32();
  const flag = reader.u8();
  const lines: TradeLine[] = [];
  // 0x02 says a list follows; anything else is the window being closed with nothing chosen.
  while (flag === 0x02 && reader.remaining >= 7 && lines.length < MAX_LINES) {
    reader.skip(1); // the layer the item is on, which the server knows already
    lines.push({ serial: reader.u32(), amount: reader.u16() });
  }
  conn.ctx.trade.buy(conn.mobile, vendor, lines);
}

/** 0x9F: what the player agreed to sell: item serial and amount for each. */
function sellRequest(conn: Connection, reader: PacketReader): void {
  if (!conn.mobile) throw new ProtocolError('no character in the world');
  const vendor = reader.u32();
  const count = reader.u16();
  const lines: TradeLine[] = [];
  for (let i = 0; i < count && reader.remaining >= 6 && lines.length < MAX_LINES; i++) {
    lines.push({ serial: reader.u32(), amount: reader.u16() });
  }
  conn.ctx.trade.sell(conn.mobile, vendor, lines);
}

/**
 * 0x6F: a secure trade's window closed (1), its box ticked (2), or, from a
 * Time of Legends client (7.0.45.65), gold and platinum offered from the
 * account (3: gold, then platinum).
 */
function secureTrade(conn: Connection, reader: PacketReader): void {
  if (!conn.mobile) throw new ProtocolError('no character in the world');
  const action = reader.u8();
  const box = reader.u32();
  if (action === 1) conn.ctx.world.trades.cancelBy(conn.mobile, box);
  else if (action === 2) conn.ctx.world.trades.accept(conn.mobile, box, reader.u32() !== 0);
  else if (action === 3 && reader.remaining >= 8)
    conn.ctx.world.trades.offerGold(conn.mobile, box, reader.u32(), reader.u32());
}

export const tradeHandlers: readonly (readonly [number, HandlerEntry])[] = [
  [0x6f, { states: ['ingame'], handle: secureTrade }],
  [0x3b, { states: ['ingame'], handle: buyRequest }],
  [0x9f, { states: ['ingame'], handle: sellRequest }],
];
