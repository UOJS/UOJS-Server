import {
  objectPropertyList,
  propertyListRevision,
  type TooltipLine,
} from '../network/outgoing/tooltips.ts';
import { atLeast } from './eras.ts';
import { canSee } from './hiding.ts';
import type { ItemRecord } from './item.ts';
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
const fallbackItem = (item: ItemRecord): TooltipLine[] =>
  item.data?.name
    ? [{ cliloc: 1042971, args: item.data.name }]
    : item.amount > 1
      ? [{ cliloc: 1050039, args: `${item.amount}\t#${LABEL(item.itemId)}` }]
      : [{ cliloc: LABEL(item.itemId) }];
const fallbackMobile = (mobile: Mobile): TooltipLine[] => [
  { cliloc: 1050045, args: ` \t${mobile.name}\t ` },
];

function itemList(world: World, item: ItemRecord): Listed {
  let lists = cached.get(world);
  if (!lists) cached.set(world, (lists = new Map()));
  const known = lists.get(item.serial);
  if (known) return known;
  const lines = world.describe?.item(item) ?? fallbackItem(item);
  const listed = { lines, hash: listHash(lines) };
  lists.set(item.serial, listed);
  return listed;
}

function mobileList(world: World, mobile: Mobile): Listed {
  const lines = world.describe?.mobile(mobile) ?? fallbackMobile(mobile);
  return { lines, hash: listHash(lines) };
}

/** The list of whatever has this serial, if it is anything. */
function listOf(world: World, serial: number): Listed | undefined {
  const mobile = world.mobiles.get(serial);
  if (mobile) return mobileList(world, mobile);
  const item = world.items.get(serial);
  return item ? itemList(world, item) : undefined;
}

/** The revision a client is told: ServUO sets a high bit on it. */
const revision = (listed: Listed): number => (0x40000000 + listed.hash) >>> 0;

/** Tells a client the revision of each of these, as they are shown to it. Nothing before Age of Shadows. */
export function sendRevisions(world: World, to: Mobile, serials: Iterable<number>): void {
  if (!to.client || !tooltipsOn(world)) return;
  for (const serial of serials) {
    const listed = listOf(world, serial);
    if (listed) to.client.send(propertyListRevision(serial, revision(listed)));
  }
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
  if (!before || !tooltipsOn(world)) return;
  const after = itemList(world, item);
  if (after.hash === before.hash) return;
  const at = whereIs(world, item.serial);
  if (!at) return;
  for (const viewer of world.watchersOf(at.map, at.x, at.y)) {
    if (
      viewer.client &&
      (!at.holder ||
        at.holder === viewer ||
        item.place.kind === 'equipped' ||
        item.place.kind === 'world')
    )
      viewer.client.send(propertyListRevision(item.serial, revision(after)));
  }
}

/** A mobile's name or the like has changed: those who can see it are told its new revision. */
export function mobileChanged(world: World, mobile: Mobile): void {
  if (!tooltipsOn(world)) return;
  const listed = mobileList(world, mobile);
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
}
