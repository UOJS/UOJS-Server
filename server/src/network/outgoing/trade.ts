import { PacketWriter, ProtocolChange, supports, type ClientVersion } from '@uojs/protocol';
import type { ItemRecord } from '../../world/item.ts';

/**
 * Packets for shops. Layouts were checked against how ClassicUO reads them
 * (PacketHandlers.cs: BuyList, OpenContainer for gump 0x30, SellList).
 */

/** The window the client opens for a vendor's wares. */
const SHOP_GUMP = 0x30;

/**
 * 0x74: the price and name of each thing in a vendor's shop container.
 *
 * It carries no item serials: the client pairs entry i with the i-th item
 * counted from the END of the container's contents as it last received them,
 * so the contents packet has to list the same items in the opposite order.
 * A name that is a number is looked up in the client's own string table.
 */
export function buyList(
  container: number,
  entries: readonly { price: number; name: string }[],
): Buffer {
  const w = new PacketWriter(0x74);
  w.u32(container).u8(entries.length);
  for (const entry of entries) {
    w.u32(entry.price)
      .u8(entry.name.length + 1)
      .ascii(entry.name, entry.name.length + 1);
  }
  return w.finish();
}

/** 0x24 for a shop: addressed to the vendor, not to a container. Newer clients expect two more bytes, zero here. */
export function shopOpen(vendor: number, version: ClientVersion | undefined): Buffer {
  if (supports(version, ProtocolChange.highSeas))
    return new PacketWriter(0x24, 9).u32(vendor).u16(SHOP_GUMP).u16(0).finish();
  return new PacketWriter(0x24, 7).u32(vendor).u16(SHOP_GUMP).finish();
}

/** 0x9E: what of the player's the vendor will buy, and for how much each. The price is 16 bits. */
export function sellList(
  vendor: number,
  offers: readonly { item: ItemRecord; price: number; name: string }[],
): Buffer {
  const w = new PacketWriter(0x9e);
  w.u32(vendor).u16(offers.length);
  for (const { item, price, name } of offers) {
    w.u32(item.serial).u16(item.itemId).u16(item.hue).u16(item.amount).u16(Math.min(0xffff, price));
    w.u16(name.length).ascii(name, name.length);
  }
  return w.finish();
}

/**
 * 0xBF sub 0x14: the context menu for something the player clicked. An
 * entry's text is a number in the client's string table; one of the old
 * short numbers (6229, up to 0x7FFF) is that number above 3,000,000, as
 * ServUO's ContextMenuEntry reads it. Where every entry falls within
 * 3,000,000 to 3,065,535 the older layout is sent, which every client reads
 * (an entry's position, its number less 3,000,000, and flags, where 1 greys
 * it out); otherwise the newer (layout 2, ServUO's DisplayContextMenu), whose
 * entries carry the whole number before their position, for the later
 * expansions' entries (Stygian Abyss's "Open Titles Menu", 1115022).
 */
export function contextMenu(
  serial: number,
  entries: readonly { index: number; cliloc: number; enabled: boolean }[],
): Buffer {
  const numbers = entries.map(({ cliloc }) => (cliloc <= 0x7fff ? 3_000_000 + cliloc : cliloc));
  const old = numbers.every((n) => n >= 3_000_000 && n <= 3_065_535);
  const w = new PacketWriter(0xbf);
  w.u16(0x14)
    .u16(old ? 1 : 2)
    .u32(serial)
    .u8(entries.length);
  entries.forEach((entry, i) => {
    if (old) w.u16(entry.index).u16(numbers[i]! - 3_000_000);
    else w.u32(numbers[i]!).u16(entry.index);
    w.u16(entry.enabled ? 0 : 1);
  });
  return w.finish();
}

/** 0x6F, display: a secure trade's window, with whoever it is with, my box and theirs. */
export function displaySecureTrade(
  them: number,
  mine: number,
  theirs: number,
  name: string,
): Buffer {
  return new PacketWriter(0x6f)
    .u8(0)
    .u32(them)
    .u32(mine)
    .u32(theirs)
    .u8(1)
    .ascii(name, 30)
    .finish();
}

/** 0x6F, close: the trade with this box is over. */
export function closeSecureTrade(box: number): Buffer {
  return new PacketWriter(0x6f).u8(1).u32(box).finish();
}

/** 0x6F, update: whether each side has ticked to accept, mine first. */
export function updateSecureTrade(box: number, mine: boolean, theirs: boolean): Buffer {
  return new PacketWriter(0x6f)
    .u8(2)
    .u32(box)
    .u32(mine ? 1 : 0)
    .u32(theirs ? 1 : 0)
    .finish();
}

/**
 * 0x6F, update gold (3), for a client from 7.0.45.65 (Time of Legends): what
 * the other trader offers from their account, gold and then platinum, shown
 * against this box (ServUO's TradeFlag.UpdateGold).
 */
export function updateSecureTradeGold(box: number, gold: number, platinum: number): Buffer {
  return new PacketWriter(0x6f).u8(3).u32(box).u32(gold).u32(platinum).finish();
}

/** 0x6F, update ledger (4), for a client from 7.0.45.65: what this trader's own account holds, gold and then platinum. */
export function updateSecureTradeLedger(box: number, gold: number, platinum: number): Buffer {
  return new PacketWriter(0x6f).u8(4).u32(box).u32(gold).u32(platinum).finish();
}

/** 0x3B from the server: the dealing with this vendor is over; the client closes the shop window. */
export function endTrade(vendor: number): Buffer {
  return new PacketWriter(0x3b).u32(vendor).u8(0).finish();
}
