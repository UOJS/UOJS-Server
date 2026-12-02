import type { Being } from '@uojs/server/scripting';
import type { GameLoop, ItemPlace, ItemRecord, Logger, Mobile, World } from '@uojs/server/core';
import type { NpcSystem } from './npcs.ts';

/**
 * Shops and the bank.
 *
 * The rules are a script written against the handles other scripts use:
 * game/economy/trade.ts. This is only how the server's packet handlers,
 * which hold its own mobiles, ask it: each thing here finds the being for a
 * mobile and asks whoever provides "trade". With no such script nobody
 * trades.
 */
export interface NamedItem {
  itemId: number;
  kind?: string;
  hue?: number;
  label?: string;
}

export interface TradeLine {
  serial: number;
  amount: number;
}

/** What the script offers under the name "trade". */
export interface Trade {
  heard(speaker: Being, text: string, keywords: readonly number[]): void;
  showMenu(viewer: Being, serial: number): void;
  chooseMenu(viewer: Being, serial: number, index: number): void;
  buy(buyer: Being, vendor: number, wanted: readonly TradeLine[]): void;
  sell(seller: Being, vendor: number, offered: readonly TradeLine[]): void;
}

const BANK_BOX = 0x0e7c;
const BANK_LAYER = 0x1d;

export class TradeSystem {
  /** How names were once looked up for the shops. The script asks the script system itself now; this is kept so that what set it still may. */
  names:
    | {
        version(): number;
        find(name: string): NamedItem | undefined;
        make(kind: string, place: ItemPlace, amount: number): ItemRecord | undefined;
      }
    | undefined;

  private readonly world: World;

  constructor(world: World, _loop: GameLoop, _npcs: NpcSystem, _log?: Logger) {
    this.world = world;
  }

  private ask(mobile: Mobile, what: (trade: Trade, who: Being) => void): void {
    const trade = this.world.services.get('trade') as Trade | undefined;
    const who = this.world.handleOf?.(mobile) as Being | undefined;
    if (trade && who) what(trade, who);
  }

  heard(speaker: Mobile, text: string, keywords: readonly number[]): void {
    this.ask(speaker, (trade, who) => trade.heard(who, text, keywords));
  }

  showMenu(viewer: Mobile, serial: number): void {
    this.ask(viewer, (trade, who) => trade.showMenu(who, serial));
  }

  chooseMenu(viewer: Mobile, serial: number, index: number): void {
    this.ask(viewer, (trade, who) => trade.chooseMenu(who, serial, index));
  }

  buy(buyer: Mobile, vendor: number, wanted: readonly TradeLine[]): void {
    this.ask(buyer, (trade, who) => trade.buy(who, vendor, wanted));
  }

  sell(seller: Mobile, vendor: number, offered: readonly TradeLine[]): void {
    this.ask(seller, (trade, who) => trade.sell(who, vendor, offered));
  }

  /** A character's bank box, made the first time it is needed: for staff putting things in one, whether or not its owner is in the game. */
  bankBox(owner: { serial: number }): ItemRecord {
    const { items } = this.world;
    return (
      items.equippedOn(owner.serial, BANK_LAYER) ??
      items.create(BANK_BOX, { kind: 'equipped', parent: owner.serial, layer: BANK_LAYER })
    );
  }
}
