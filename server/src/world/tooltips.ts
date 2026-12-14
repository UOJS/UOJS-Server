import {
  objectPropertyList,
  propertyListRevision,
  type TooltipLine,
} from '../network/outgoing/tooltips.ts';
import { atLeast } from './eras.ts';
import { canSee } from './hiding.ts';
import type { ItemRecord } from './item.ts';
import { pileOf } from './item-traits.ts';
import type { Mobile } from './mobile.ts';
import { type World } from './world.ts';

/**
 * Tooltips: the list of properties a client shows when the pointer rests on
 * an item or a mobile, from Age of Shadows on (before it there were none).
 *
 * What a thing says is the game's, asked of whatever describes things
 * (scripts/game/items/tooltips.ts, through `world.describe`). What is here
 * is the protocol: a list is sent when the client asks for it, and the
 * client is told each list's revision as the thing is shown, and again when
 * it changes, so that it asks again only when there is something new.
 */

export type { TooltipLine };

/** How the game describes things for their tooltips: set by the scripts. Without it, a thing says only its name. */
export interface Describer {
  item(item: ItemRecord): readonly TooltipLine[] | undefined;
  mobile(mobile: Mobile): readonly TooltipLine[] | undefined;
}

interface Listed {
  lines: readonly TooltipLine[];
  hash: number;
}

/** Items' lists, worked out once and kept until the item changes, by world. Mobiles' are worked out when asked: they are few, and change often. */
const cached = new WeakMap<World, Map<number, Listed>>();

/** Whether the world has tooltips at all: from Age of Shadows on. */
export const tooltipsOn = (world: World): boolean => atLeast(world.era, 'aos');

/** A string's hash that is the same on every machine and every run, for the revision of a list. */
function stringHash(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** A list's revision, folded as ServUO folds it: each number, and each line's arguments, into 32 bits. */
export function listHash(lines: readonly TooltipLine[]): number {
  let hash = 0;
  const add = (value: number): void => {
    hash ^= value & 0x3ffffff;
    hash ^= (value >>> 26) & 0x3f;
  };
  for (const line of lines) {
    add(line.cliloc);
    if (line.args) add(stringHash(line.args));
  }
  return hash >>> 0;
}

/** What an item is called when nothing describes it: the client's own name for its graphic. */
const LABEL = (itemId: number): number => (itemId < 0x4000 ? 1020000 + itemId : 1078872 + itemId);
function fallbackItem(world: World, item: ItemRecord): TooltipLine[] {
  if (item.data?.name) return [{ cliloc: 1042971, args: item.data.name }];
  const corpse = world.corpses.get(item.serial);
  if (corpse) return [{ cliloc: 1046414, args: corpse.name }]; // the remains of ~1_NAME~
  const pile = pileOf(item);
  return pile > 1
    ? [{ cliloc: 1050039, args: `${pile}\t#${LABEL(item.itemId)}` }]
    : [{ cliloc: LABEL(item.itemId) }];
}
const fallbackMobile = (mobile: Mobile): TooltipLine[] => [
  { cliloc: 1050045, args: ` \t${mobile.name}\t ` },
];

function itemList(world: World, item: ItemRecord): Listed {
  let lists = cached.get(world);
  if (!lists) cached.set(world, (lists = new Map()));
  const known = lists.get(item.serial);
  if (known) return known;
  const lines = world.describe?.item(item) ?? fallbackItem(world, item);
  const listed = { lines, hash: listHash(lines) };
  lists.set(item.serial, listed);
  return listed;
}

function mobileList(world: World, mobile: Mobile): Listed {
  const lines = world.describe?.mobile(mobile) ?? fallbackMobile(mobile);
  return { lines, hash: listHash(lines) };
}

/**
 * How long a mobile's revision is remembered, in milliseconds. What a mobile says of itself comes
 * from many systems, none of which tells of every change, so it is not kept for longer: but in a
 * crowd, or when many arrive at once, the same one is shown to dozens within a second. Only the
 * revision is remembered: whoever then asks for the list is answered with it worked out afresh.
 */
const REVISION_MS = 1000;
/** How often those told from memory are looked at again, and how many at a time. */
const RECHECK_MS = 50;
const RECHECKED_AT_ONCE = 40;
const revisions = new WeakMap<Mobile, { name: string; hash: number; until: number }>();
/**
 * The mobiles whose remembered revision someone has been told, by world: each is worked out once
 * more when its time is up, and those who see it are told if it has changed meanwhile.
 */
class Told {
  readonly mobiles = new Map<Mobile, { hash: number; due: number; changed: boolean }>();
  private running = false;
  private readonly world: World;
  constructor(world: World) {
    this.world = world;
  }

  add(mobile: Mobile, hash: number, due: number): void {
    if (!this.mobiles.has(mobile)) this.mobiles.set(mobile, { hash, due, changed: false });
    this.run();
  }

  private run(): void {
    if (this.running || this.mobiles.size === 0) return;
    this.running = true;
    setTimeout(() => {
      this.running = false;
      this.recheck();
      this.run();
    }, RECHECK_MS).unref();
  }

  private recheck(): void {
    const { world } = this;
    const now = performance.now();
    let checked = 0;
    for (const [mobile, said] of this.mobiles) {
      if (said.due > now) continue;
      this.mobiles.delete(mobile);
      if (world.mobiles.get(mobile.serial) !== mobile) continue;
      try {
        const { hash } = mobileList(world, mobile);
        if (said.changed || hash !== said.hash) mobileChanged(world, mobile);
        else revisions.set(mobile, { name: mobile.name, hash, until: now + REVISION_MS });
      } catch (error) {
        revisions.delete(mobile);
        world.trouble?.(`the tooltip of ${mobile.name}`, error);
      }
      if (++checked >= RECHECKED_AT_ONCE) break;
    }
  }
}
const told = new WeakMap<World, Told>();

function mobileHash(world: World, mobile: Mobile): number {
  const now = performance.now();
  const known = revisions.get(mobile);
  if (known && known.until > now && known.name === mobile.name) {
    let telling = told.get(world);
    if (!telling) told.set(world, (telling = new Told(world)));
    telling.add(mobile, known.hash, known.until);
    return known.hash;
  }
  const { hash } = mobileList(world, mobile);
  revisions.set(mobile, { name: mobile.name, hash, until: now + REVISION_MS });
  // Others were told something else, and are still to be told of this.
  const said = told.get(world)?.mobiles.get(mobile);
  if (said && said.hash !== hash) said.changed = true;
  return hash;
}

/** The list of whatever has this serial, if it is anything. */
function listOf(world: World, serial: number): Listed | undefined {
  const mobile = world.mobiles.get(serial);
  if (mobile) return mobileList(world, mobile);
  const item = world.items.get(serial);
  return item ? itemList(world, item) : undefined;
}

/** The revision a client is told: ServUO sets a high bit on it. */
const revision = (listed: { hash: number }): number => (0x40000000 + listed.hash) >>> 0;

/** Tells a client the revision of each of these, as they are shown to it. Nothing before Age of Shadows. */
export function sendRevisions(world: World, to: Mobile, serials: Iterable<number>): void {
  if (!to.client) return;
  for (const packet of revisionPackets(world, serials)) to.client.send(packet);
}

/** The packets that tell a client the revision of each of these. None before Age of Shadows. */
export function revisionPackets(world: World, serials: Iterable<number>): Buffer[] {
  const packets: Buffer[] = [];
  if (!tooltipsOn(world)) return packets;
  for (const serial of serials) {
    const mobile = world.mobiles.get(serial);
    const item = mobile ? undefined : world.items.get(serial);
    try {
      const hash = mobile
        ? mobileHash(world, mobile)
        : item
          ? itemList(world, item).hash
          : undefined;
      if (hash !== undefined) packets.push(propertyListRevision(serial, revision({ hash })));
    } catch (error) {
      // A script that fails to describe one thing: it is shown all the same, and the others say theirs.
      world.trouble?.(`the tooltip of 0x${serial.toString(16)}`, error);
    }
  }
  return packets;
}

/** Sends a client the whole lists of these, wherever they are: for a window that shows their properties as the pointer rests on them (a gump's itemproperty). */
export function sendLists(world: World, to: Mobile, serials: Iterable<number>): void {
  if (!to.client || !tooltipsOn(world)) return;
  for (const serial of serials) {
    const listed = listOf(world, serial);
    if (listed) to.client.send(objectPropertyList(serial, listed.hash, listed.lines));
  }
}

/** Where something is in the world: an item's own spot on the ground, or that of whoever holds it, however deep. */
function whereIs(
  world: World,
  serial: number,
): { map: number; x: number; y: number; holder?: Mobile } | undefined {
  const mobile = world.mobiles.get(serial);
  if (mobile) return { map: mobile.map, x: mobile.x, y: mobile.y, holder: mobile };
  let item = world.items.get(serial);
  for (let depth = 0; item && depth < 64; depth++) {
    const place = item.place;
    if (place.kind === 'world') return { map: place.map, x: place.x, y: place.y };
    const parent = place.kind === 'held' ? place.by : place.parent;
    const holder = world.mobiles.get(parent);
    if (holder) return { map: holder.map, x: holder.x, y: holder.y, holder };
    item = world.items.get(parent);
  }
  return undefined;
}

/** Answers a client that asked for these lists: those it can see, and that are near enough to be shown to it. */
export function answerRequest(world: World, asker: Mobile, serials: readonly number[]): void {
  if (!asker.client || !tooltipsOn(world)) return;
  for (const serial of serials) {
    const at = whereIs(world, serial);
    if (!at || !world.inViewOf(asker, at.map, at.x, at.y)) continue;
    if (at.holder && at.holder !== asker && !canSee(asker, at.holder, world)) continue;
    const listed = listOf(world, serial);
    if (listed) asker.client.send(objectPropertyList(serial, listed.hash, listed.lines));
  }
}

/**
 * Something about an item has changed: its list is worked out again, and if
 * it now says something else, those who can see the item are told its new
 * revision, so that they ask for it.
 */
export function itemChanged(world: World, item: ItemRecord): void {
  const lists = cached.get(world);
  const before = lists?.get(item.serial);
  lists?.delete(item.serial);
  if (before) tellIfNew(world, item, before.hash);
}

/** Tells those who can see an item its new revision, if it no longer says what it did. */
function tellIfNew(world: World, item: ItemRecord, before: number, ownerOnly = false): void {
  if (!tooltipsOn(world)) return;
  const after = itemList(world, item);
  if (after.hash === before) return;
  const at = whereIs(world, item.serial);
  if (!at) return;
  if (ownerOnly && at.holder && !at.holder.npc) {
    at.holder.client?.send(propertyListRevision(item.serial, revision(after)));
    // In a secure trade's box, the other trader sees it too.
    const partner = world.trades.boxAround(item)?.trade?.partner;
    if (partner !== undefined)
      world.mobiles.get(partner)?.client?.send(propertyListRevision(item.serial, revision(after)));
    return;
  }
  for (const viewer of world.watchersOf(at.map, at.x, at.y)) {
    if (
      viewer.client &&
      (!at.holder ||
        at.holder === viewer ||
        // What a creature carries (a pack animal, a vendor) may be open before anyone near.
        (ownerOnly && at.holder.npc !== undefined) ||
        item.place.kind === 'equipped' ||
        item.place.kind === 'world')
    )
      viewer.client.send(propertyListRevision(item.serial, revision(after)));
  }
}

/** Containers whose contents have changed and whose viewers are still to be told, each with the hash of what it last said, by world. */
const unsettled = new WeakMap<World, Map<number, number>>();

/**
 * What a container holds has changed: it, and each container it is in, may
 * say another weight. Their lists are forgotten at once, so that whoever asks
 * is answered rightly, and those who see them are told together when the work
 * in hand is done, so that a hundred things moved make one message and not a
 * hundred. What a player carries is told to them alone, and to whoever they
 * are trading with: every reagent and
 * arrow spent changes their pack, and a crowd is not told of each.
 */
export function contentsChanged(world: World, container: number): void {
  const lists = cached.get(world);
  if (!lists || lists.size === 0) return;
  const visited = new Set<number>();
  let item = world.items.get(container);
  while (item && !visited.has(item.serial)) {
    visited.add(item.serial);
    const before = lists.get(item.serial);
    if (before) {
      lists.delete(item.serial);
      let waiting = unsettled.get(world);
      if (!waiting) {
        unsettled.set(world, (waiting = new Map()));
        queueMicrotask(() => settle(world));
      }
      if (!waiting.has(item.serial)) waiting.set(item.serial, before.hash);
    }
    item = item.place.kind === 'container' ? world.items.get(item.place.parent) : undefined;
  }
}

/** Tells of the containers whose contents have changed. */
function settle(world: World): void {
  const waiting = unsettled.get(world);
  unsettled.delete(world);
  for (const [serial, before] of waiting ?? []) {
    const item = world.items.get(serial);
    if (!item) continue;
    try {
      tellIfNew(world, item, before, true);
    } catch {
      // A script that fails to describe it: nothing waits on this to catch it, and whoever next asks for the list meets the same failure where it is logged.
    }
  }
}

/** A mobile's name or the like has changed: those who can see it are told its new revision. */
export function mobileChanged(world: World, mobile: Mobile): void {
  if (!tooltipsOn(world)) return;
  // Everyone near is told, so whoever was told from memory has nothing more to wait for.
  revisions.delete(mobile);
  told.get(world)?.mobiles.delete(mobile);
  const listed = { hash: mobileHash(world, mobile) };
  for (const viewer of world.watchersOf(mobile.map, mobile.x, mobile.y)) {
    if (viewer.client && canSee(viewer, mobile, world))
      viewer.client.send(propertyListRevision(mobile.serial, revision(listed)));
  }
}

/** An item is gone from the world: so is the list worked out for it. */
export function itemGone(world: World, item: ItemRecord): void {
  cached.get(world)?.delete(item.serial);
}

/** How many items' lists are kept: for whoever watches what the server holds. */
export function listsKept(world: World): number {
  return cached.get(world)?.size ?? 0;
}

/** Forgets every item's list: when the scripts that describe things are read again, or the era moves. */
export function forgetLists(world: World): void {
  cached.get(world)?.clear();
  for (const mobile of world.mobiles.values()) revisions.delete(mobile);
}
