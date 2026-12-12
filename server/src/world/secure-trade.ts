import { ProtocolChange, supports } from '@uojs/protocol';
import { who } from '../events.ts';
import type { ItemRecord } from './item.ts';
import { Layer } from './item.ts';
import type { Mobile } from './mobile.ts';
import type { World } from './world.ts';
import {
  closeSecureTrade,
  displaySecureTrade,
  updateSecureTrade,
  updateSecureTradeGold,
  updateSecureTradeLedger,
} from '../network/outgoing/trade.ts';
import { containerContents, containerItem } from '../network/outgoing/items.ts';
import { clilocMessage, tellRefusal } from '../network/outgoing/items.ts';
import { removeObject, systemMessage } from '../network/outgoing/world.ts';
import { announceItem } from './inventory.ts';
import { sendStatus } from './status.ts';
import { burdenOf, contentsOf, growthOf, holdProblem } from './weight.ts';

/**
 * Secure trading between two players, as the client has it and ServUO does
 * it (Server/SecureTrade.cs): an item dropped on another player opens a
 * window between them, each with a box of their own that both can see.
 * Either may put things in their own box and take them out again; each
 * ticks to accept, and a change to either box takes both ticks away. When
 * both have ticked, each box goes into the other's pack, unless a pack could
 * not hold what it would get (Publish 3): then the trade fails, as a cancel.
 * Closing the window, dying, leaving, going to another facet or standing more
 * than two steps apart cancels it, and each takes back what they put in; what
 * their pack will not hold by then is put at their feet. One who dies has
 * what they offered go to their corpse with the rest of their pack
 * (game/combat/corpses.ts).
 *
 * A trade's boxes are not saved; what is in one is saved as in its owner's
 * pack, so a crash gives it back to them. One trade at a time each, as
 * ServUO's players have it.
 *
 * What may be traded is the shard's rules' to say too (`forbid('trade')`).
 *
 * From Time of Legends (Publish 90) gold and platinum may be offered from
 * the account as well, by a client that can (7.0.45.65 on: the window's
 * gold and platinum fields, 0x6F's "update gold" from the client). Each is
 * shown their own account's balance (the ledger) and what the other offers;
 * changing an offer takes both ticks away, as changing a box does (ServUO
 * leaves them, so an offer could be lowered after the other had accepted).
 * An offer is checked against the account only when both have ticked, and a
 * trade whose offer is more than its account holds is not done: both ticks
 * are taken away and the one short is told. Whether there is an account to
 * offer from at all is the scripts' to say (`currency`); an older client
 * trades gold as coins, as before.
 *
 * From Endless Journey (Publish 100: "There is now a delay when toggling
 * acceptance of trades in the trade window") a tick may not be changed again
 * so soon after the trader last changed it, nor put on so soon after either
 * box or offer changed: the scripts say how long (`pause`), and a tick sent
 * too soon is not taken, the window shown as it stands.
 */

/** A platinum, in gold. */
export const PLATINUM = 1_000_000_000;

/** The graphic of a trade's box, as ServUO's SecureTradeContainer. */
const TRADE_BOX = 0x1e5e;
/** Where on its owner a trade's box hangs: above anything worn or shown. */
export const TRADE_LAYER = 0x40;
const RANGE = 2;

/** A sum of gold as a trader is told it: "3 platinum and 1,500 gold", "1,500 gold". */
function goldWords(amount: number): string {
  const [platinum, gold] = [Math.floor(amount / PLATINUM), amount % PLATINUM];
  const n = (v: number): string => v.toLocaleString('en-US');
  if (platinum > 0 && gold > 0) return `${n(platinum)} platinum and ${n(gold)} gold`;
  return platinum > 0 ? `${n(platinum)} platinum` : `${n(gold)} gold`;
}

interface Side {
  mobile: Mobile;
  box: ItemRecord;
  accepted: boolean;
  /** The gold offered from their account, in whole gold (platinum and gold together). */
  gold: number;
  /** When they last ticked or unticked, by the game's clock in seconds. */
  tickedAt?: number;
}

/** Account gold, as a trade can offer it: given by the scripts. */
export interface TradeCurrency {
  /** What someone has in their account to offer; undefined if they have no account gold to offer (before Time of Legends). */
  balance(mobile: Mobile): number | undefined;
  /** Apply both offers or leave both balances untouched. Notify only after item delivery. */
  settle(one: Mobile, other: Mobile, oneGold: number, otherGold: number): false | (() => void);
}

interface Trade {
  one: Side;
  other: Side;
  /** When a box or an offer last changed, by the game's clock in seconds. */
  changedAt?: number;
}

/** How long a tick waits, as the scripts say: from Endless Journey. */
export interface TradePause {
  /** The seconds a trader waits after changing their tick, or after the trade changed, before ticking again; 0 for none. */
  seconds(mobile: Mobile): number;
  /** The game's clock, in seconds. */
  now(): number;
}

export class SecureTrades {
  private readonly trades = new Set<Trade>();
  /** Told when a trade is done: what each gave. */
  completed:
    | ((
        one: Mobile,
        other: Mobile,
        oneGave: readonly ItemRecord[],
        otherGave: readonly ItemRecord[],
      ) => void)
    | undefined;
  /** Set by the script system: the account gold a trade may offer, from Time of Legends on. */
  currency: TradeCurrency | undefined;
  /** Set by the script system: the pause before a tick may change, from Endless Journey on. */
  pause: TradePause | undefined;

  private readonly world: World;

  constructor(world: World) {
    this.world = world;
  }

  /** The trade someone is in, if any. */
  tradeOf(mobile: Mobile): Trade | undefined {
    for (const trade of this.trades)
      if (trade.one.mobile === mobile || trade.other.mobile === mobile) return trade;
    return undefined;
  }

  /** The trade a box belongs to, and which side it is. */
  private boxOf(serial: number): { trade: Trade; side: Side; them: Side } | undefined {
    for (const trade of this.trades) {
      if (trade.one.box.serial === serial) return { trade, side: trade.one, them: trade.other };
      if (trade.other.box.serial === serial) return { trade, side: trade.other, them: trade.one };
    }
    return undefined;
  }

  /** Whether an item is a trade's box. */
  isBox(item: ItemRecord): boolean {
    return item.trade !== undefined;
  }

  /**
   * Someone has dropped what they hold on another player: a trade is opened
   * between them if there is none, and the thing goes into their box. False
   * if it could not be, and they are told why.
   */
  offer(from: Mobile, to: Mobile, item: ItemRecord): boolean {
    const trade = this.begin(from, to, item);
    if (!trade) return false;
    const mine = trade.one.mobile === from ? trade.one : trade.other;
    const theirs = mine === trade.one ? trade.other : trade.one;
    if (!this.carried(mine, theirs, item)) return false;
    this.put(item, mine.box, {
      x: 44 + Math.floor(Math.random() * 40),
      y: 60 + Math.floor(Math.random() * 20),
    });
    return true;
  }

  /** Whether each could hold all one side offers with this added: the giver if it comes back, the receiver if it goes through. The giver is told why not; staff are not held to it. */
  private carried(mine: Side, theirs: Side, item: ItemRecord, pile?: ItemRecord): boolean {
    const from = mine.mobile;
    if (from.accessLevel > 0) return true;
    const tell = (number: number): false => (from.client?.send(clilocMessage(number)), false);
    // Put on a pile already offered, it is only what that pile grows by.
    const offered = [
      ...this.world.items.childrenOf(mine.box.serial).map((one) => burdenOf(this.world, one)),
      pile ? growthOf(this.world, pile, item) : burdenOf(this.world, item),
    ].reduce((sum, one) => ({ weight: sum.weight + one.weight, items: sum.items + one.items }), {
      weight: 0,
      items: 0,
    });
    const holds = (who: Mobile): boolean => {
      const pack = this.world.items.equippedOn(who.serial, Layer.backpack);
      return pack !== undefined && holdProblem(this.world, pack, offered) === undefined;
    };
    if (!holds(from)) return tell(1004040); // You would not be able to hold this if the trade failed.
    if (!holds(theirs.mobile)) return tell(1004039); // The recipient of this trade would not be able to carry this.
    return true;
  }

  /**
   * Whether a trader may put what they hold into their own box themselves,
   * as the client does with everything after the first thing offered: what
   * the shard's rules will not have traded is not, nor what either could not
   * carry. False if it may not, and they are told why.
   */
  accepts(from: Mobile, box: ItemRecord, item: ItemRecord, pile?: ItemRecord): boolean {
    const found = this.boxOf(box.serial);
    if (!found || found.side.mobile !== from) return false;
    const forbidden = this.world.forbidden?.('trade', from, { to: found.them.mobile, item });
    if (forbidden !== undefined) {
      tellRefusal(from.client, forbidden);
      return false;
    }
    return this.carried(found.side, found.them, item, pile);
  }

  /**
   * Opens a trade between two players if there is none, with nothing in it
   * yet (Time of Legends' "Trade" on another player, for trading account
   * gold), or finds theirs. Undefined if it could not be, and they are told why.
   */
  begin(from: Mobile, to: Mobile, item?: ItemRecord): Trade | undefined {
    const tell = (number: number): undefined => void from.client?.send(clilocMessage(number));
    if (from === to || from.npc || to.npc || from.dead || to.dead || !to.client || !from.client)
      return undefined;
    const forbidden = this.world.forbidden?.('trade', from, { to, item });
    if (forbidden !== undefined) {
      tellRefusal(from.client, forbidden);
      return undefined;
    }
    const trade = this.tradeOf(from);
    if (trade && trade.one.mobile !== to && trade.other.mobile !== to) return tell(1062781); // You are already trading with someone else!
    if (trade) return trade;
    if (to.holding) return tell(1062727); // You cannot trade with someone who is dragging something.
    if (this.tradeOf(to)) return tell(1062779); // That person is already involved in a trade
    return this.open(from, to);
  }

  /** Whether someone may offer gold from their account in a trade: the scripts say they have an account to offer from, and their client can. */
  private offersGold(mobile: Mobile): boolean {
    return (
      supports(mobile.client?.version, ProtocolChange.timeOfLegends) &&
      this.currency?.balance(mobile) !== undefined
    );
  }

  /** Shows someone their account's balance in the trade window (the ledger): gold, then platinum. */
  private sendLedger(side: Side): void {
    if (!this.offersGold(side.mobile)) return;
    const balance = this.currency?.balance(side.mobile) ?? 0;
    side.mobile.client?.send(
      updateSecureTradeLedger(
        side.box.serial,
        balance % PLATINUM,
        Math.min(0x7fffffff, Math.floor(balance / PLATINUM)),
      ),
    );
  }

  /**
   * A trader offers gold and platinum from their account (0x6F "update
   * gold"): the other is shown the offer, and both ticks are taken away.
   * Nothing for a client or a world that cannot, or a number no client sends.
   */
  offerGold(mobile: Mobile, boxSerial: number, gold: number, platinum: number): void {
    const found = this.boxOf(boxSerial);
    if (!found || found.side.mobile !== mobile || !this.offersGold(mobile)) return;
    const whole = (n: number): boolean => Number.isInteger(n) && n >= 0 && n <= 0x7fffffff;
    if (!whole(gold) || !whole(platinum)) return;
    const offered = platinum * PLATINUM + gold;
    if (!Number.isSafeInteger(offered)) return;
    found.side.gold = offered;
    // The other is shown it on their own box, as the gold their partner offers.
    found.them.mobile.client?.send(
      updateSecureTradeGold(
        found.them.box.serial,
        offered % PLATINUM,
        Math.floor(offered / PLATINUM),
      ),
    );
    this.sendLedger(found.side);
    this.changed(boxSerial);
  }

  /** What each side of someone's trade offers from their account, mine first; nothing if they are in none. */
  goldOffered(mobile: Mobile): { mine: number; theirs: number } | undefined {
    const trade = this.tradeOf(mobile);
    if (!trade) return undefined;
    const [mine, theirs] =
      trade.one.mobile === mobile ? [trade.one, trade.other] : [trade.other, trade.one];
    return { mine: mine.gold, theirs: theirs.gold };
  }

  private open(a: Mobile, b: Mobile): Trade {
    const boxFor = (owner: Mobile, partner: Mobile): ItemRecord => {
      const box = this.world.items.create(
        TRADE_BOX,
        { kind: 'equipped', parent: owner.serial, layer: TRADE_LAYER },
        1,
        0,
        true,
      );
      box.trade = { owner: owner.serial, partner: partner.serial };
      return box;
    };
    const trade: Trade = {
      one: { mobile: a, box: boxFor(a, b), accepted: false, gold: 0 },
      other: { mobile: b, box: boxFor(b, a), accepted: false, gold: 0 },
    };
    this.trades.add(trade);
    for (const [me, them] of [
      [trade.one, trade.other],
      [trade.other, trade.one],
    ] as const) {
      const client = me.mobile.client;
      if (!client) continue;
      // Each box as a container on its owner, theirs first, then the window: mine on the left.
      client.send(
        containerItem(
          { ...them.box, place: { kind: 'container', parent: them.mobile.serial, x: 0, y: 0 } },
          client.version,
        ),
      );
      client.send(
        containerItem(
          { ...me.box, place: { kind: 'container', parent: me.mobile.serial, x: 0, y: 0 } },
          client.version,
        ),
      );
      client.send(
        displaySecureTrade(them.mobile.serial, me.box.serial, them.box.serial, them.mobile.name),
      );
      client.send(updateSecureTrade(me.box.serial, false, false));
      this.sendLedger(me);
    }
    return trade;
  }

  /** Moves something into a box and shows it to both. */
  private put(item: ItemRecord, box: ItemRecord, at: { x: number; y: number }): void {
    this.world.items.move(item, { kind: 'container', parent: box.serial, ...at });
    const found = this.boxOf(box.serial);
    if (!found) return;
    for (const side of [found.side, found.them]) {
      const client = side.mobile.client;
      if (client) client.send(containerItem(item, client.version));
    }
    this.changed(box.serial);
  }

  /** Something went into a box or came out of it: both ticks are taken away. */
  changed(boxSerial: number): void {
    const found = this.boxOf(boxSerial);
    if (!found) return;
    found.trade.one.accepted = false;
    found.trade.other.accepted = false;
    found.trade.changedAt = this.pause?.now();
    this.sendTicks(found.trade);
  }

  /** The box a container is, or is within, if it is a trade's. */
  boxAround(container: ItemRecord | undefined): ItemRecord | undefined {
    let current = container;
    for (let depth = 0; current && depth < 64; depth++) {
      if (current.trade) return current;
      current =
        current.place.kind === 'container' ? this.world.items.get(current.place.parent) : undefined;
    }
    return undefined;
  }

  private sendTicks(trade: Trade): void {
    trade.one.mobile.client?.send(
      updateSecureTrade(trade.one.box.serial, trade.one.accepted, trade.other.accepted),
    );
    trade.other.mobile.client?.send(
      updateSecureTrade(trade.other.box.serial, trade.other.accepted, trade.one.accepted),
    );
  }

  /** A trader ticks or unticks. When both have ticked, it is done. */
  accept(mobile: Mobile, boxSerial: number, accepted: boolean): void {
    const found = this.boxOf(boxSerial);
    if (!found || (found.trade.one.mobile !== mobile && found.trade.other.mobile !== mobile))
      return;
    const mine = found.trade.one.mobile === mobile ? found.trade.one : found.trade.other;
    // From Endless Journey a tick changed too soon is not taken.
    const wait = this.pause?.seconds(mobile) ?? 0;
    if (wait > 0 && this.pause && mine.accepted !== accepted) {
      const now = this.pause.now();
      const since = Math.max(
        mine.tickedAt ?? -Infinity,
        accepted ? (found.trade.changedAt ?? -Infinity) : -Infinity,
      );
      if (now - since < wait) return this.sendTicks(found.trade);
      mine.tickedAt = now;
    }
    // A trader who has died, left or gone out of reach since is in no trade: it is over, not done.
    if (!this.standing(found.trade)) return this.cancel(found.trade);
    mine.accepted = accepted;
    if (found.trade.one.accepted && found.trade.other.accepted) this.complete(found.trade);
    else this.sendTicks(found.trade);
  }

  /** A trader closes the window. */
  cancelBy(mobile: Mobile, boxSerial: number): void {
    const found = this.boxOf(boxSerial);
    if (found && (found.trade.one.mobile === mobile || found.trade.other.mobile === mobile))
      this.cancel(found.trade);
  }

  private complete(trade: Trade): void {
    // Publish 3: "If the items are too heavy for the player or if the items would exceed the number
    // of items the player can carry, the trade will fail. All items in the trade window will go back
    // into each character's pack." Each pack is weighed against what the other box would put in it.
    let fails = false;
    for (const [giver, receiver] of [
      [trade.one, trade.other],
      [trade.other, trade.one],
    ] as const) {
      const problem = this.overfills(giver, receiver.mobile);
      if (problem === false) continue;
      fails = true;
      giver.mobile.client?.send(clilocMessage(1004039)); // The recipient of this trade would not be able to carry this.
      receiver.mobile.client?.send(systemMessage(problem));
    }
    if (fails) return this.cancel(trade);
    // Gold offered from an account is there when it is done, or nothing is.
    const short = [trade.one, trade.other].filter(
      (side) => side.gold > 0 && (this.currency?.balance(side.mobile) ?? 0) < side.gold,
    );
    if (short.length > 0) {
      for (const side of short)
        side.mobile.client?.send(
          systemMessage('You do not have enough currency to complete this trade.'),
        );
      trade.one.accepted = false;
      trade.other.accepted = false;
      this.sendTicks(trade);
      return;
    }
    const oneGave = this.world.items.childrenOf(trade.one.box.serial);
    const otherGave = this.world.items.childrenOf(trade.other.box.serial);
    const oneGold = trade.one.gold;
    const otherGold = trade.other.gold;
    const notify =
      oneGold || otherGold
        ? (this.currency?.settle(trade.one.mobile, trade.other.mobile, oneGold, otherGold) ?? false)
        : undefined;
    if (notify === false) {
      trade.one.accepted = trade.other.accepted = false;
      this.sendTicks(trade);
      for (const side of [trade.one, trade.other])
        side.mobile.client?.send(systemMessage('The currency offers could not be exchanged.'));
      return;
    }
    const showOne = this.empty(trade.one, trade.other.mobile);
    const showOther = this.empty(trade.other, trade.one.mobile);
    this.close(trade, showOne, showOther);
    notify?.();
    for (const [me, them, gave, got] of [
      [trade.one, trade.other, oneGold, otherGold],
      [trade.other, trade.one, otherGold, oneGold],
    ] as const) {
      if (gave > 0)
        me.mobile.client?.send(
          systemMessage(`You traded ${goldWords(gave)} to ${them.mobile.name}.`),
        );
      if (got > 0)
        me.mobile.client?.send(
          systemMessage(`You received ${goldWords(got)} from ${them.mobile.name}.`),
        );
    }
    this.completed?.(trade.one.mobile, trade.other.mobile, oneGave, otherGave);
    this.world.events.emit('trade.completed', {
      one: who(trade.one.mobile),
      other: who(trade.other.mobile),
      oneGave: oneGave.length,
      otherGave: otherGave.length,
      ...(oneGold > 0 || otherGold > 0 ? { oneGaveGold: oneGold, otherGaveGold: otherGold } : {}),
    });
  }

  /**
   * Why someone's pack could not take all that is in a side's box, or false if it could. Staff are
   * not held to the limits; one with no pack has it all at their feet.
   */
  private overfills(side: Side, into: Mobile): string | false {
    if (into.accessLevel > 0) return false;
    const pack = this.world.items.equippedOn(into.serial, Layer.backpack);
    if (!pack) return false;
    return holdProblem(this.world, pack, contentsOf(this.world, side.box)) ?? false;
  }

  /**
   * Everything in a box goes into someone's pack, as much as it will hold, and the rest at their
   * feet, as anything given to someone whose pack is full is: a pack is never left over its limits.
   */
  private empty(side: Side, into: Mobile): () => void {
    const pack = this.world.items.equippedOn(into.serial, Layer.backpack);
    const items = this.world.items.childrenOf(side.box.serial);
    const fallen: ItemRecord[] = [];
    for (const item of items) {
      const fits =
        pack !== undefined &&
        (into.accessLevel > 0 ||
          holdProblem(this.world, pack, burdenOf(this.world, item)) === undefined);
      if (pack && fits)
        this.world.items.move(item, {
          kind: 'container',
          parent: pack.serial,
          x: item.place.kind === 'container' ? item.place.x : 50,
          y: item.place.kind === 'container' ? item.place.y : 50,
        });
      else {
        fallen.push(item);
        this.world.items.move(item, {
          kind: 'world',
          map: into.map,
          x: into.x,
          y: into.y,
          z: into.z,
        });
      }
    }
    return () => {
      for (const item of items) {
        for (const viewer of [side.mobile, into]) viewer.client?.send(removeObject(item.serial));
        if (fallen.includes(item)) announceItem(this.world, item);
        else if (into.client) into.client.send(containerItem(item, into.client.version));
      }
      if (pack && into.client)
        into.client.send(
          containerContents(this.world.items.childrenOf(pack.serial), into.client.version),
        );
      if (pack && fallen.length > 0)
        into.client?.send(
          systemMessage('Your backpack cannot hold it all. The rest is at your feet.'),
        );
    };
  }

  /** Each takes back what they put in, and the window closes. */
  cancel(trade: Trade): void {
    if (!this.trades.has(trade)) return;
    const showOne = this.empty(trade.one, trade.one.mobile);
    const showOther = this.empty(trade.other, trade.other.mobile);
    this.close(trade, showOne, showOther);
  }

  private close(trade: Trade, showOne: () => void, showOther: () => void): void {
    this.trades.delete(trade);
    for (const side of [trade.one, trade.other]) this.world.items.delete(side.box);
    showOne();
    showOther();
    for (const side of [trade.one, trade.other]) {
      side.mobile.client?.send(closeSecureTrade(side.box.serial));
      for (const viewer of [trade.one.mobile, trade.other.mobile])
        viewer.client?.send(removeObject(side.box.serial));
    }
    // What each carries may have changed: what was in a box weighed on whoever put it there.
    for (const side of [trade.one, trade.other]) sendStatus(this.world, side.mobile);
  }

  /** Whether a trade's traders are both alive, here, on one facet and within two steps. */
  private standing(trade: Trade): boolean {
    const [a, b] = [trade.one.mobile, trade.other.mobile];
    const here = (m: Mobile): boolean =>
      this.world.mobiles.get(m.serial) === m && m.client !== undefined && !m.dead;
    return (
      here(a) &&
      here(b) &&
      a.map === b.map &&
      Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= RANGE
    );
  }

  /** Cancels every trade that no longer stands. */
  validate(): void {
    for (const trade of this.trades) if (!this.standing(trade)) this.cancel(trade);
  }
}
