/**
 * Items are plain data, not a class per kind of item. What an item can do
 * (be worn and where, hold other items, stack) comes from the client's
 * tiledata for its graphic, looked up in item-traits.ts. An item in memory is
 * the same object that is written to the world save.
 */

import type { ChangeLog } from '../storage/change-log.ts';
import { SECTOR_SHIFT, sectorKeyOf, stripSectors, type Spot2 } from './sectors.ts';

export const ITEM_SERIAL_BASE = 0x40000000;

export const Layer = {
  oneHanded: 1,
  outerTorso: 22,
  twoHanded: 2,
  shoes: 3,
  pants: 4,
  shirt: 5,
  hair: 11,
  facialHair: 16,
  backpack: 21,
  /** Highest layer that is something worn; above it are mounts, shop lists and the bank. */
  lastWorn: 24,
  /** What someone rides: an item that stands for the creature while it is ridden. */
  mount: 25,
  /** A vendor's wares, and the shelf of things players sold it. The client wants both to exist. */
  shopBuy: 0x1a,
  shopResale: 0x1b,
  /** A character's bank box. */
  bank: 0x1d,
} as const;

/** Where an item is. Exactly one of these at a time. */
export type ItemPlace =
  | { kind: 'world'; map: number; x: number; y: number; z: number }
  /** Inside a container item; x and y are its position in the container's window. */
  | { kind: 'container'; parent: number; x: number; y: number }
  | { kind: 'equipped'; parent: number; layer: number }
  /** On a player's cursor, between a lift and a drop. */
  | { kind: 'held'; by: number };

/**
 * What an item knows beyond what kind of thing it is. Most items know
 * nothing, and have none of this.
 */
export interface ItemData {
  /** A spellbook: the spells written in it, as sixteen hex digits; the lowest bit is the first spell. */
  spells?: string;
  /** A rune that has been marked: where it leads. */
  mark?: { map: number; x: number; y: number; z: number };
  /** A name given to this particular item, as a marked rune is named for its place. */
  name?: string;
  /** A conjured wall or field: what it does, who made it and with how much Magery, and whether it bars the way. */
  field?: { kind: string; caster: number; magery: number; blocks: boolean };
  /** A moongate conjured by a spell: where it leads. */
  gate?: { map: number; x: number; y: number; z: number };
  /** The scripted kind of item this is, by name, when it is one (see scripting/). */
  kind?: string;
  /** What scripts have chosen to remember about this one item: charges, who made it. */
  props?: Record<string, unknown>;
  /** A creature's body: when, on the game's clock (milliseconds), it goes, with whatever is still in it. */
  decaysAt?: number;
  /** Saved although a creature carries it, which is not saved itself: a pet's pack, which goes with the pet when it is put back. */
  keep?: boolean;
  /** A container that holds more than most, in stones: a pack animal's holds 1600. */
  holds?: number;
  /** A container with its own say of how many things it holds, where that is not the usual 125. */
  holdsItems?: number;
  /**
   * A quest item, from Mondain's Legacy on: one a quest counts or gave. It
   * piles with nothing, and a pile of them is lifted whole or not at all.
   * What else that means (where it may go, that it stays with its owner when
   * they die) is the quest scripts' to say.
   */
  questItem?: boolean;
  /**
   * What a thing is infused with, from Endless Journey's Treasures of
   * Khaldun ('caddellite'): a pile infused piles only with one infused alike,
   * and a plain one only with a plain one. What it does is the scripts'.
   */
  infused?: string;
  /** The hue the client is shown in place of the item's own, while a script wants it so: a quest item's 0x04EA. */
  shownHue?: number;
}

/** The hue the client is to draw an item in: the one a script shows it in, if any, or its own. */
export const shownHueOf = (item: ItemRecord): number => item.data?.shownHue ?? item.hue;

export interface ItemRecord {
  serial: number;
  /** Graphic, which is also what defines the item's traits. */
  itemId: number;
  hue: number;
  amount: number;
  place: ItemPlace;
  /**
   * True for an item that is not saved: what a creature that is not saved wears
   * and carries, a thing made to pass. It becomes an ordinary saved item the moment it is put
   * somewhere lasting, such as a player's pack or the ground. The item index
   * keeps this up to date; nothing else should set it.
   */
  transient?: boolean;
  /** What this particular item knows; see ItemData. Change it through the item index so it is saved. */
  data?: ItemData;
  /** Part of the scenery: players cannot pick it up and it never decays. Set by staff. */
  fixed?: boolean;
  /** For the box of a secure trade (secure-trade.ts): whose it is, and who they trade with. Never saved. */
  trade?: { owner: number; partner: number };
}

/** Serials from here up to the item range belong to creatures, which are never saved. */
export const TRANSIENT_MOBILE_BASE = 0x20000000;

const NO_ITEMS: readonly ItemRecord[] = [];
const sectorKey = (map: number, x: number, y: number): number =>
  sectorKeyOf(map, x >> SECTOR_SHIFT, y >> SECTOR_SHIFT);
/**
 * A tile's key, each tile of each map its own: a small whole number (quick to look up) on maps no
 * more than 8,192 tiles wide and high, as all the client's are. Any other spot's is below nought:
 * on a larger map of a shard's own, or just off a map's edge, where scripts may look too.
 */
const tileKey = (map: number, x: number, y: number): number =>
  ((x | y) & ~8191) === 0
    ? (map * 8192 + x) * 8192 + y
    : -1 - ((map * 0x40000 + x + 0x10000) * 0x40000 + y + 0x10000);

/** What an item knows that changes what its container weighs or counts (see weight.ts). */
const BURDEN = ['weight', 'items', 'weightReduction'] as const;

/**
 * Every item in the world, with the indexes needed to find them: by serial,
 * by what they are inside or worn by, and by map sector for items on the ground.
 */
export class ItemIndex {
  private readonly bySerial = new Map<number, ItemRecord>();
  private readonly byParent = new Map<number, Set<ItemRecord>>();
  private readonly bySector = new Map<number, Set<ItemRecord>>();
  /**
   * What lies on each tile that has anything on it, in the order it came there: the one thing, as
   * most tiles have, or a list of them. A list is never changed, only put in the place of another,
   * so `at` may hand it out and whoever goes through it may move or delete what is on it.
   */
  private readonly byTile = new Map<number, ItemRecord | readonly ItemRecord[]>();
  private readonly onCursors = new Set<ItemRecord>();
  nextSerial = ITEM_SERIAL_BASE;
  /** When each item on the ground was put where it lies, by serial. Decay reads this. */
  readonly groundSince = new Map<number, number>();
  /** The time used for `groundSince`; set to the game loop's clock once there is one. */
  now: () => number = Date.now;
  /** Told when an item is deleted, so that records kept about it elsewhere can go too. */
  onDeleted: ((item: ItemRecord) => void) | undefined;
  /** Told when what an item knows, how many it is, or its graphic changes: what it says of itself may have too. */
  onChanged: ((item: ItemRecord) => void) | undefined;
  /** Told, with the container's serial, when what a container holds changes: something put in, taken out or gone, or of another number, graphic or weight. Not for what is deeper in it. */
  onContentsChanged: ((container: number) => void) | undefined;
  /** Told, with the serial of the container or the mobile it is in or on, when what that weighs may have changed: something put in or on, taken away, or of another number, graphic or weight. Packs and bank boxes are told of too. */
  onBurdenChanged: ((holder: number) => void) | undefined;
  /** Told, with the mobile's serial, when something is taken into or out of a mobile's hands. */
  onHandsChanged: ((mobile: number) => void) | undefined;
  /** Told, with the mobile's serial, when what a mobile wears changes: something put on, taken off, altered or gone (not their pack or bank box). */
  onWornChanged: ((mobile: number) => void) | undefined;
  /**
   * Whether a creature, by serial, is one that is not saved (summoned, called up for an event):
   * what it wears and carries is not saved either. Set by the creatures engine; until then no
   * creature's things are saved.
   */
  passing: (mobile: number) => boolean = () => true;

  /** The mobile wearing an item in a place, if it is worn (a pack or a bank box is not). */
  private static wearer(place: ItemPlace): number | undefined {
    return place.kind === 'equipped' && place.layer !== Layer.backpack && place.layer !== Layer.bank
      ? place.parent
      : undefined;
  }

  /** Tells of a change to what the container a place is in holds, if it is in one, and to what whoever has it carries. */
  private contentsChanged(place: ItemPlace): void {
    if (place.kind === 'container') this.onContentsChanged?.(place.parent);
    if (place.kind === 'container' || place.kind === 'equipped')
      this.onBurdenChanged?.(place.parent);
  }

  /** Every change made through this index is recorded in `changes`, which is what gets saved. */
  private readonly changes: ChangeLog;

  constructor(changes: ChangeLog) {
    this.changes = changes;
  }

  get size(): number {
    return this.bySerial.size;
  }

  all(): IterableIterator<ItemRecord> {
    return this.bySerial.values();
  }

  held(): IterableIterator<ItemRecord> {
    return this.onCursors.values();
  }

  get(serial: number): ItemRecord | undefined {
    return this.bySerial.get(serial);
  }

  /** Makes an item. Pass `transient` for one that should not be saved even though it lies in the world. */
  create(itemId: number, place: ItemPlace, amount = 1, hue = 0, transient = false): ItemRecord {
    const item: ItemRecord = { serial: this.nextSerial++, itemId, hue, amount, place };
    if (transient || this.inTransientPlace(place)) item.transient = true;
    this.add(item);
    return item;
  }

  /** Whether something put in this place would be inside or on something that is not saved. */
  private inTransientPlace(place: ItemPlace): boolean {
    if (place.kind === 'container') {
      // What is put in a trade's box is still its owner's, and is saved as in their pack.
      const parent = this.bySerial.get(place.parent);
      return parent?.transient === true && parent.trade === undefined;
    }
    if (place.kind === 'equipped')
      return (
        place.parent >= TRANSIENT_MOBILE_BASE &&
        place.parent < ITEM_SERIAL_BASE &&
        this.passing(place.parent)
      );
    return false;
  }

  /** A creature has become one that is saved, or one that is not: what it wears and carries follows. */
  passingChanged(mobile: number): void {
    for (const item of this.childrenOf(mobile))
      if (item.place.kind === 'equipped')
        this.setTransient(item, item.data?.keep !== true && this.inTransientPlace(item.place));
  }

  private setTransient(item: ItemRecord, transient: boolean): void {
    if ((item.transient === true) === transient) return;
    if (transient) {
      item.transient = true;
      this.changes.itemDeleted(item);
    } else {
      delete item.transient;
      this.changes.item(item);
    }
    for (const child of this.childrenOf(item.serial)) this.setTransient(child, transient);
  }

  /** Adds an item that already has a serial, as when loading a save. */
  add(item: ItemRecord): void {
    this.bySerial.set(item.serial, item);
    this.index(item, true);
    if (item.serial >= this.nextSerial) this.nextSerial = item.serial + 1;
    if (!item.transient) this.changes.item(item);
    this.contentsChanged(item.place);
    const wearer = ItemIndex.wearer(item.place);
    if (wearer !== undefined) this.onWornChanged?.(wearer);
  }

  /** Moves an item. Always use this, so the indexes follow. */
  move(item: ItemRecord, place: ItemPlace): void {
    const was = item.place;
    if (
      was.kind === 'world' &&
      place.kind === 'world' &&
      sectorKey(was.map, was.x, was.y) === sectorKey(place.map, place.x, place.y)
    ) {
      // Found where it was found before (a ship's fittings at each step): only when it was put down is new.
      const moved = was.x !== place.x || was.y !== place.y;
      if (moved) this.leaveTile(item, was.map, was.x, was.y);
      item.place = place;
      if (moved) this.joinTile(item, place.map, place.x, place.y);
      this.groundSince.set(item.serial, this.now());
    } else {
      this.index(item, false);
      item.place = place;
      this.index(item, true);
    }
    for (const hand of [was, place]) {
      if (
        hand.kind === 'equipped' &&
        (hand.layer === Layer.oneHanded || hand.layer === Layer.twoHanded)
      )
        this.onHandsChanged?.(hand.parent);
    }
    // On a cursor an item stays as it was; anywhere else, where it now is decides whether it is saved.
    if (place.kind !== 'held')
      this.setTransient(item, item.data?.keep !== true && this.inTransientPlace(place));
    if (!item.transient) this.changes.item(item);
    this.contentsChanged(was);
    this.contentsChanged(place);
    const [before, after] = [ItemIndex.wearer(was), ItemIndex.wearer(place)];
    if (before !== undefined) this.onWornChanged?.(before);
    if (after !== undefined && after !== before) this.onWornChanged?.(after);
  }

  /** A serial from the item range for something that is not an item record, such as a house. */
  allocateSerial(): number {
    return this.nextSerial++;
  }

  /** Changes an item's graphic, as when a door opens. Use this, not assignment, so the change is saved. */
  setItemId(item: ItemRecord, itemId: number): void {
    item.itemId = itemId;
    if (!item.transient) this.changes.item(item);
    this.onChanged?.(item);
    this.contentsChanged(item.place);
  }

  /** Colours an item. Use this, not assignment, so the change is saved. */
  setHue(item: ItemRecord, hue: number): void {
    item.hue = hue;
    if (!item.transient) this.changes.item(item);
    this.onChanged?.(item);
  }

  /** Makes an item part of the scenery, or not. Use this, not assignment, so the change is saved. */
  setFixed(item: ItemRecord, fixed: boolean): void {
    if ((item.fixed === true) === fixed) return;
    if (fixed) item.fixed = true;
    else delete item.fixed;
    if (!item.transient) this.changes.item(item);
    this.onChanged?.(item);
  }

  /** Items lying on one tile. */
  at(map: number, x: number, y: number): readonly ItemRecord[] {
    const lying = this.byTile.get(tileKey(map, x, y));
    if (lying === undefined) return NO_ITEMS;
    return Array.isArray(lying) ? lying : [lying as ItemRecord];
  }

  private joinTile(item: ItemRecord, map: number, x: number, y: number): void {
    const key = tileKey(map, x, y);
    const lying = this.byTile.get(key);
    if (lying === undefined) this.byTile.set(key, item);
    else if (Array.isArray(lying)) {
      if (!lying.includes(item)) this.byTile.set(key, [...lying, item]);
    } else if (lying !== item) this.byTile.set(key, [lying as ItemRecord, item]);
  }

  private leaveTile(item: ItemRecord, map: number, x: number, y: number): void {
    const key = tileKey(map, x, y);
    const lying = this.byTile.get(key);
    if (lying === item) this.byTile.delete(key);
    else if (Array.isArray(lying)) {
      const left = lying.filter((other) => other !== item);
      if (left.length === 1) this.byTile.set(key, left[0] as ItemRecord);
      else if (left.length !== lying.length) this.byTile.set(key, left);
    }
  }

  /** Sets what an item knows. Use this, not assignment, so the change is saved. */
  setData(item: ItemRecord, data: ItemData): void {
    const was = item.data;
    item.data = data;
    if (!item.transient) this.changes.item(item);
    this.onChanged?.(item);
    // Most of what an item knows is nothing to what it is in: only what it weighs and counts as there is.
    if (BURDEN.some((key) => was?.props?.[key] !== data.props?.[key]))
      this.contentsChanged(item.place);
    const wearer = ItemIndex.wearer(item.place);
    if (wearer !== undefined) this.onWornChanged?.(wearer);
  }

  /** Changes how many are in a stack. Use this, not assignment, so the change is saved. */
  setAmount(item: ItemRecord, amount: number): void {
    item.amount = amount;
    if (!item.transient) this.changes.item(item);
    this.onChanged?.(item);
    this.contentsChanged(item.place);
  }

  /** Deletes an item and everything inside it. */
  delete(item: ItemRecord): void {
    for (const child of [...this.childrenOf(item.serial)]) this.delete(child);
    this.index(item, false);
    this.bySerial.delete(item.serial);
    if (!item.transient) this.changes.itemDeleted(item);
    this.onDeleted?.(item);
    this.contentsChanged(item.place);
    const wearer = ItemIndex.wearer(item.place);
    if (wearer !== undefined) this.onWornChanged?.(wearer);
  }

  /**
   * Takes an item, and everything inside it, out of the world for a while without deleting it:
   * its saved row is left as it is, and nothing is told. For what a saved creature wears and
   * carries while its kind is not loaded. Returns them all, to hand to `putBack` later.
   */
  setAside(item: ItemRecord): ItemRecord[] {
    const taken: ItemRecord[] = [item];
    for (const child of this.childrenOf(item.serial)) taken.push(...this.setAside(child));
    this.index(item, false);
    this.bySerial.delete(item.serial);
    return taken;
  }

  /** Puts back what `setAside` took out, as it was: nothing is marked for the save, for its rows are as they were. */
  putBack(items: readonly ItemRecord[]): void {
    for (const item of items) {
      if (this.bySerial.has(item.serial)) continue;
      this.bySerial.set(item.serial, item);
      this.index(item, true);
      const wearer = ItemIndex.wearer(item.place);
      if (wearer !== undefined) this.onWornChanged?.(wearer);
    }
  }

  /** Items inside a container, or worn by a mobile. */
  childrenOf(parent: number): readonly ItemRecord[] {
    const children = this.byParent.get(parent);
    return children ? [...children] : [];
  }

  equippedOn(mobile: number, layer: number): ItemRecord | undefined {
    for (const item of this.byParent.get(mobile) ?? []) {
      if (item.place.kind === 'equipped' && item.place.layer === layer) return item;
    }
    return undefined;
  }

  /** Items on the ground within `range` tiles of a point. */
  inRange(map: number, x: number, y: number, range: number): ItemRecord[] {
    const found: ItemRecord[] = [];
    for (let sx = Math.max(0, x - range) >> SECTOR_SHIFT; sx <= (x + range) >> SECTOR_SHIFT; sx++) {
      for (
        let sy = Math.max(0, y - range) >> SECTOR_SHIFT;
        sy <= (y + range) >> SECTOR_SHIFT;
        sy++
      ) {
        for (const item of this.bySector.get((map * 4096 + sx) * 4096 + sy) ?? []) {
          const place = item.place;
          if (
            place.kind === 'world' &&
            Math.abs(place.x - x) <= range &&
            Math.abs(place.y - y) <= range
          ) {
            found.push(item);
          }
        }
      }
    }
    return found;
  }

  /** Items on the ground within `range` tiles of `at` and not within `butRange` of `but`: what comes into sight on going from `but` to `at`. */
  comeInto(
    map: number,
    at: Spot2,
    range: number,
    but: Spot2,
    butRange: number = range,
  ): ItemRecord[] {
    const found: ItemRecord[] = [];
    for (const key of stripSectors(map, at, but, range, butRange)) {
      const sector = this.bySector.get(key);
      if (!sector) continue;
      for (const item of sector) {
        const place = item.place;
        if (
          place.kind === 'world' &&
          Math.abs(place.x - at.x) <= range &&
          Math.abs(place.y - at.y) <= range &&
          (Math.abs(place.x - but.x) > butRange || Math.abs(place.y - but.y) > butRange)
        )
          found.push(item);
      }
    }
    return found;
  }

  /**
   * What an item ultimately rests in: a spot on the ground, a mobile (worn, in
   * its pack, or on its cursor), or nothing if a parent is missing.
   */
  rootOf(
    item: ItemRecord,
  ):
    | { kind: 'world'; map: number; x: number; y: number }
    | { kind: 'mobile'; serial: number }
    | undefined {
    let current = item;
    const visited = new Set<ItemRecord>();
    while (!visited.has(current)) {
      visited.add(current);
      const place = current.place;
      if (place.kind === 'world') return place;
      if (place.kind === 'equipped') return { kind: 'mobile', serial: place.parent };
      if (place.kind === 'held') return { kind: 'mobile', serial: place.by };
      const parent = this.bySerial.get(place.parent);
      if (!parent) return undefined;
      current = parent;
    }
    return undefined;
  }

  /** True if `item` is `container` or is somewhere inside it. */
  isWithin(item: ItemRecord, container: ItemRecord): boolean {
    let current: ItemRecord | undefined = item;
    const visited = new Set<ItemRecord>();
    while (current && !visited.has(current)) {
      if (current === container) return true;
      visited.add(current);
      current =
        current.place.kind === 'container' ? this.bySerial.get(current.place.parent) : undefined;
    }
    return false;
  }

  private index(item: ItemRecord, present: boolean): void {
    const place = item.place;
    let bucket: Map<number, Set<ItemRecord>>;
    let key: number;
    if (place.kind === 'world') {
      bucket = this.bySector;
      key = sectorKey(place.map, place.x, place.y);
      if (present) {
        this.groundSince.set(item.serial, this.now());
        this.joinTile(item, place.map, place.x, place.y);
      } else {
        this.groundSince.delete(item.serial);
        this.leaveTile(item, place.map, place.x, place.y);
      }
    } else if (place.kind === 'held') {
      if (present) this.onCursors.add(item);
      else this.onCursors.delete(item);
      return;
    } else {
      bucket = this.byParent;
      key = place.parent;
    }
    let set = bucket.get(key);
    if (present) {
      if (!set) bucket.set(key, (set = new Set()));
      set.add(item);
    } else if (set) {
      set.delete(item);
      if (set.size === 0) bucket.delete(key);
    }
  }
}

/**
 * Whether someone sees an item where it lies in a container or on the
 * ground: everyone does, but one a script has kept for some
 * (`Thing.setSeenBy`, as a creature's corpse shares out its loot for a
 * while, or a quest's find on the ground) is seen only by those it names,
 * by staff, and by creatures, until its time is up (`props.seenBy`).
 */
export function seesItem(
  viewer: { serial: number; accessLevel: number; npc?: unknown },
  item: ItemRecord,
  now = Date.now(),
): boolean {
  const kept = item.data?.props?.['seenBy'] as { serials?: number[]; until?: number } | undefined;
  if (!kept || !Array.isArray(kept.serials) || viewer.accessLevel > 0 || viewer.npc) return true;
  if (typeof kept.until === 'number' && now >= kept.until) return true;
  return kept.serials.includes(viewer.serial);
}
