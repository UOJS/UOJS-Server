import { isDeepStrictEqual } from 'node:util';
import { atLeast } from './eras.ts';
import * as out from '../network/outgoing/items.ts';
import { removeObject, systemMessage } from '../network/outgoing/world.ts';
import { Layer, seesItem, type ItemPlace, type ItemRecord } from './item.ts';
import { sound } from '../network/outgoing/effects.ts';
import {
  containerDropSound,
  DROP_SOUND,
  HELD_IN_BOTH,
  ItemId,
  liftSound,
  ownDropSound,
} from './item-traits.ts';
import type { CharacterRecord, Mobile } from './mobile.ts';
import { showGroundItem } from './show-item.ts';
import { sendRevisions } from './tooltips.ts';
import { burdenOf, growthOf, holdProblem } from './weight.ts';
import { type World } from './world.ts';

/**
 * Moving items about: lifting, dropping, equipping, and telling the right
 * clients. The rules are written from what has to hold for the world to stay
 * consistent and not be cheatable, not from another server's checks:
 *
 * - A client can only act on an item it could plausibly touch: on the ground
 *   within reach, or in or on its own character.
 * - An item is in exactly one place. While on a cursor it is "held", and where
 *   it came from is remembered so any failure puts it back.
 * - Every request names an item by serial; nothing about the item is taken
 *   from the client.
 */

export const REACH = 2;
/** How far above their feet someone may put a thing down: onto a table, not onto the floor above. */
const DROP_REACH_UP = 17;
const MAX_STACK = 60000;
/** Layers that are part of the body and cannot be taken off. */
const FIXED_LAYERS: readonly number[] = [Layer.hair, Layer.facialHair, Layer.backpack, Layer.bank];
const NO_CONTAINER = 0xffffffff;

function viewers(world: World, map: number, x: number, y: number): Mobile[] {
  return world.watchersOf(map, x, y).filter((mobile) => !mobile.entering);
}

/** Who should be told about an item at a place: everyone in sight of it, or just the owner of the pack it is in. */
export function audience(world: World, place: ItemPlace): Mobile[] {
  if (place.kind === 'world') return viewers(world, place.map, place.x, place.y);
  if (place.kind === 'held') return [];
  if (place.kind === 'equipped') {
    const wearer = world.mobiles.get(place.parent);
    // One still coming into the world is shown to others, dressed, as they arrive.
    return wearer && !wearer.entering ? viewers(world, wearer.map, wearer.x, wearer.y) : [];
  }
  const container = world.items.get(place.parent);
  const root = container && world.items.rootOf(container);
  if (!root) return [];
  if (root.kind === 'world') return viewers(world, root.map, root.x, root.y);
  const owner = world.mobiles.get(root.serial);
  // Inside a secure trade's box, the other trader sees it too.
  const box = world.trades.boxAround(container);
  const partner = box?.trade ? world.mobiles.get(box.trade.partner) : undefined;
  return [owner, partner].filter(
    (one): one is Mobile => one?.client !== undefined && !one.entering,
  );
}

/** Tells clients about an item where it now is. */
export function announceItem(world: World, item: ItemRecord): void {
  for (const mobile of audience(world, item.place)) showItemTo(world, mobile, item);
}

/** Shows one of those who may see an item where it is; false if they may not see it there. */
function showItemTo(world: World, mobile: Mobile, item: ItemRecord): boolean {
  const place = item.place;
  // What is kept for others in a container is not shown to them (seesItem).
  if (place.kind === 'held' || (place.kind === 'container' && !seesItem(mobile, item)))
    return false;
  const version = mobile.client?.version;
  if (place.kind === 'world') showGroundItem(world, mobile, item);
  else if (place.kind === 'equipped') mobile.client?.send(out.wornItem(item));
  else mobile.client?.send(out.containerItem(item, version));
  if (place.kind !== 'world') sendRevisions(world, mobile, [item.serial]);
  return true;
}

/** Moves an item to a spot on the ground, and tells whoever could see it before or can now. */
export function moveGroundItem(
  world: World,
  item: ItemRecord,
  to: { map: number; x: number; y: number; z: number },
): void {
  const before = audience(world, item.place);
  world.items.move(item, { kind: 'world', ...to });
  const after = new Set(audience(world, item.place));
  // Someone who saw it where it was, and is too far from where it went, is told it is gone.
  for (const mobile of before)
    if (!after.has(mobile)) mobile.client?.send(removeObject(item.serial));
  announceItem(world, item);
}

/** Deletes an item (and anything in it) and tells whoever could see it. */
export function removeItem(world: World, item: ItemRecord): void {
  for (const mobile of audience(world, item.place)) mobile.client?.send(removeObject(item.serial));
  world.items.delete(item);
}

/** Tells clients an item is gone from where it was. `except` already knows (it took it). */
function announceGone(world: World, item: ItemRecord, was: ItemPlace, except: Mobile): void {
  for (const mobile of audience(world, was)) {
    if (mobile !== except) mobile.client?.send(removeObject(item.serial));
  }
}

export function canReach(world: World, mobile: Mobile, item: ItemRecord): boolean {
  const root = world.items.rootOf(item);
  if (!root) return false;
  if (root.kind === 'mobile') {
    if (root.serial !== mobile.serial)
      return (
        reachesInto(world, mobile, item, root.serial) ||
        reachesOnto(world, mobile, item, root.serial)
      );
    // The bank box and what is in it are within reach only where the box was opened: a step away closes it.
    const bank = world.items.equippedOn(mobile.serial, Layer.bank);
    if (!bank || !world.items.isWithin(item, bank)) return true;
    const at = mobile.bankOpenAt;
    return at?.map === mobile.map && at.x === mobile.x && at.y === mobile.y && at.z === mobile.z;
  }
  // Near enough, and not on the other side of a wall.
  return (
    root.map === mobile.map &&
    Math.abs(root.x - mobile.x) <= REACH &&
    Math.abs(root.y - mobile.y) <= REACH &&
    world.sees(mobile, item)
  );
}

/**
 * Whether someone may reach into what a creature carries in its pack: its
 * master may (a pack animal's, as ServUO's PackAnimal has it), its friends, and staff,
 * from no further than they reach anything.
 */
function reachesInto(world: World, mobile: Mobile, item: ItemRecord, carrier: number): boolean {
  const creature = world.mobiles.get(carrier);
  if (!creature?.npc) return false;
  // Its master, staff, and those its master has made its friends (game/creatures/pets.ts); a player vendor's owner (game/economy/player-vendors.ts).
  const friend = (): boolean =>
    (
      world.services.get('pets') as { isFriend?(pet: unknown, who: unknown): boolean } | undefined
    )?.isFriend?.(world.handleOf?.(creature), world.handleOf?.(mobile)) === true;
  const keeper = (): boolean =>
    (
      world.services.get('player-vendors') as
        { mayHandle?(vendor: unknown, who: unknown): boolean } | undefined
    )?.mayHandle?.(world.handleOf?.(creature), world.handleOf?.(mobile)) === true;
  if (creature.npc.master !== mobile.serial && mobile.accessLevel === 0 && !friend() && !keeper())
    return false;
  const pack = world.items.equippedOn(creature.serial, Layer.backpack);
  if (!pack || !(item === pack || world.items.isWithin(item, pack))) return false;
  return (
    creature.map === mobile.map &&
    Math.abs(creature.x - mobile.x) <= REACH &&
    Math.abs(creature.y - mobile.y) <= REACH
  );
}

/** The systems whose creatures may be dressed on their paperdolls: each says by whom, and in what. */
const DRESSERS: readonly string[] = ['mannequins', 'player-vendors'];

/**
 * Whether someone may dress a creature: a mannequin or a player vendor by its owner, their systems
 * say (game/features/mannequins/index.ts, game/economy/player-vendors.ts), with the thing to be
 * put on where it is asked of one.
 */
export function dresses(
  world: World,
  mobile: Mobile,
  creature: Mobile,
  item?: ItemRecord,
): boolean {
  if (!creature.npc) return false;
  return DRESSERS.some((name) => {
    const system = world.services.get(name) as
      { mayDress?(wearer: unknown, who: unknown, thing?: unknown): boolean } | undefined;
    return (
      system?.mayDress?.(
        world.handleOf?.(creature),
        world.handleOf?.(mobile),
        item && world.thingOf?.(item),
      ) === true
    );
  });
}

/**
 * Whether someone may take what a creature they dress wears straight off it, or (`putting`) put
 * the thing they hold on it, from no further than they reach anything.
 */
function reachesOnto(
  world: World,
  mobile: Mobile,
  item: ItemRecord,
  wearer: number,
  putting = false,
): boolean {
  const creature = world.mobiles.get(wearer);
  if (!creature) return false;
  if (!putting && (item.place.kind !== 'equipped' || item.place.parent !== wearer)) return false;
  return (
    creature.map === mobile.map &&
    Math.abs(creature.x - mobile.x) <= REACH &&
    Math.abs(creature.y - mobile.y) <= REACH &&
    dresses(world, mobile, creature, putting ? item : undefined)
  );
}

function backpackOf(world: World, mobile: Mobile): ItemRecord | undefined {
  return world.items.equippedOn(mobile.serial, Layer.backpack);
}

/** A spot inside a container window for an item dropped without one. */
function spotIn(): { x: number; y: number } {
  return { x: 44 + Math.floor(Math.random() * 100), y: 65 + Math.floor(Math.random() * 60) };
}

/** Where a held item goes when it returns, including when recovered from a save. */
export function heldReturnPlace(
  world: World,
  mobile: Mobile,
  { item, origin }: NonNullable<Mobile['holding']>,
  canUseContainer: (container: ItemRecord) => boolean = () => true,
): ItemPlace {
  if (origin.kind === 'world') return origin;
  if (origin.kind === 'container') {
    const parent = world.items.get(origin.parent);
    if (parent && !world.items.isWithin(parent, item) && canUseContainer(parent)) return origin;
  }
  if (
    origin.kind === 'equipped' &&
    (world.mobiles.has(origin.parent) || world.characters.has(origin.parent)) &&
    !world.items.equippedOn(origin.parent, origin.layer)
  )
    return origin;

  const pack = backpackOf(world, mobile);
  return pack && !world.items.isWithin(pack, item) && canUseContainer(pack)
    ? { kind: 'container', parent: pack.serial, x: 75, y: 75 }
    : { kind: 'world', map: mobile.map, x: mobile.x, y: mobile.y, z: mobile.z };
}

/** Whether what someone lifted is still on their cursor: a script may have used it up or moved it meanwhile. */
function stillHeld(world: World, mobile: Mobile, item: ItemRecord): boolean {
  return (
    world.items.get(item.serial) === item &&
    item.place.kind === 'held' &&
    item.place.by === mobile.serial
  );
}

/**
 * What someone lifted is no longer on their cursor: used up, or put somewhere
 * by a script (an ethereal mount's statuette, into the mount it became). The
 * lift is over and the thing stays where it is now; nothing is moved back, so
 * it is never in two places. Their client lets go of it and is shown it where
 * it is, or told it is gone if they cannot see it there.
 */
function letGo(world: World, mobile: Mobile, item: ItemRecord): void {
  mobile.holding = undefined;
  if (!mobile.client) return;
  mobile.client.send(out.dropAccepted());
  const here = world.items.get(item.serial) === item;
  if (!here || !audience(world, item.place).includes(mobile) || !showItemTo(world, mobile, item))
    mobile.client.send(removeObject(item.serial));
}

/** Puts the held item back where it came from, or failing that in the pack or at the player's feet. */
export function putBack(world: World, mobile: Mobile): void {
  const holding = mobile.holding;
  if (!holding) return;
  const { item, origin } = holding;
  if (!stillHeld(world, mobile, item)) return letGo(world, mobile, item);
  mobile.holding = undefined;

  const place = heldReturnPlace(world, mobile, holding);
  if (place !== origin && place.kind === 'container') Object.assign(place, spotIn());
  world.items.move(item, place);
  announceItem(world, item);
  // Back on whoever wore it: it is worn again, as it stopped being worn when it was lifted.
  const wearer = place.kind === 'equipped' ? world.mobiles.get(place.parent) : undefined;
  if (wearer) world.itemEquipped?.(wearer, item);
}

/**
 * Takes something worn off whoever wears it and puts it somewhere else (onto
 * their corpse as they die, into their pack), telling its kind it was taken
 * off (`world.itemUnequipped`) as a player's own lifting of it does. Nobody
 * is shown anything: that is for whoever calls this. Something not worn is
 * simply moved.
 */
export function takeOff(world: World, item: ItemRecord, to: ItemPlace): void {
  const was = item.place;
  world.items.move(item, to);
  if (was.kind !== 'equipped' || was.layer > Layer.lastWorn) return;
  // Moved from one of their layers to another of theirs, it is still worn.
  if (to.kind === 'equipped' && to.parent === was.parent) return;
  const wearer = world.mobiles.get(was.parent);
  if (wearer) world.itemUnequipped?.(wearer, item);
}

/** Lift request. Returns a reject reason, or undefined if the item is now on the cursor. */
export function lift(
  world: World,
  mobile: Mobile,
  serial: number,
  amount: number,
): number | undefined {
  if (mobile.dead) return out.LiftReject.cannotLift;
  if (mobile.holding) return out.LiftReject.alreadyHolding;
  const item = world.items.get(serial);
  if (!item || item.place.kind === 'held') return out.LiftReject.cannotLift;
  // A body stays where it fell, for staff as for anyone; and what someone rides is not a thing to be picked up.
  if (item.place.kind === 'equipped' && item.place.layer === Layer.mount)
    return out.LiftReject.cannotLift;
  if (item.itemId === ItemId.corpse || world.corpses.has(item.serial))
    return out.LiftReject.cannotLift;
  // A secure trade's box is the trade's own: only what is in it is taken out.
  if (item.trade) return out.LiftReject.cannotLift;
  // Doors and the fittings of a building stay where they are, except for staff.
  if (mobile.accessLevel === 0 && (item.fixed || world.isFixture?.(item)))
    return out.LiftReject.cannotLift;
  if (!canReach(world, mobile, item)) {
    const root = world.items.rootOf(item);
    if (root?.kind === 'mobile') return out.LiftReject.belongsToAnother;
    const near =
      root !== undefined &&
      root.map === mobile.map &&
      Math.abs(root.x - mobile.x) <= REACH &&
      Math.abs(root.y - mobile.y) <= REACH;
    return near ? out.LiftReject.outOfSight : out.LiftReject.outOfRange;
  }
  if (item.place.kind === 'equipped' && FIXED_LAYERS.includes(item.place.layer))
    return out.LiftReject.cannotLift;
  const forbidden = world.forbidden?.('lift', mobile, item);
  if (forbidden !== undefined) {
    out.tellRefusal(mobile.client, forbidden);
    return out.LiftReject.cannotLift;
  }

  const origin = item.place;
  const part = world.traits(item.itemId).stackable && amount >= 1 && amount < item.amount;
  // A pile of quest items is taken whole: "Stacks of quest items cannot be unstacked."
  if (part && item.data?.questItem && mobile.accessLevel === 0) {
    mobile.client?.send(out.clilocMessage(1074868));
    return out.LiftReject.inspecific;
  }
  // Taking part of a stack leaves the rest behind as a new item, which is all the pile was: its kind, its name, what it knows.
  if (part) {
    const rest = world.items.create(item.itemId, origin, item.amount - amount, item.hue);
    if (item.data) world.items.setData(rest, structuredClone(item.data));
    world.items.setAmount(item, amount);
    announceItem(world, rest);
    world.itemSplit?.(mobile, item, rest);
  }

  // Taken out of a secure trade's box, both lose their ticks; it was seen by both.
  const box =
    origin.kind === 'container'
      ? world.trades.boxAround(world.items.get(origin.parent))
      : undefined;
  const sawIt = audience(world, origin);
  world.items.move(item, { kind: 'held', by: mobile.serial });
  mobile.holding = { item, origin };
  if (box) {
    for (const viewer of sawIt)
      if (viewer !== mobile) viewer.client?.send(removeObject(item.serial));
    world.trades.changed(box.serial);
  } else announceGone(world, item, origin, mobile);
  // Whoever picks it up hears it, where they stand.
  const picked = liftSound(item.itemId);
  if (picked !== undefined) mobile.client?.send(sound(picked, mobile));
  // Taken off: whoever was wearing it, which is not always whoever lifted it.
  const wearer = origin.kind === 'equipped' ? world.mobiles.get(origin.parent) : undefined;
  if (wearer) world.itemUnequipped?.(wearer, item);
  return undefined;
}

/** Tells the player why a container will not take what they are holding, if it will not. Staff are not held to the limits. */
function refuses(
  world: World,
  mobile: Mobile,
  container: ItemRecord,
  item: ItemRecord,
  pile?: ItemRecord,
): boolean {
  if (mobile.accessLevel > 0) return false;
  const adding = pile ? growthOf(world, pile, item) : burdenOf(world, item);
  const problem = holdProblem(world, container, adding, pile !== undefined);
  if (problem) mobile.client?.send(systemMessage(problem));
  return problem !== undefined;
}

/** Asks the shard's rules whether something may be put into a container or onto someone (a game's piece stays on its board); tells the player why not. */
function putForbidden(
  world: World,
  mobile: Mobile,
  item: ItemRecord,
  into: Mobile | ItemRecord,
  joins?: ItemRecord,
): boolean {
  const forbidden = world.forbidden?.('put', mobile, { item, into, ...(joins ? { joins } : {}) });
  if (forbidden !== undefined) out.tellRefusal(mobile.client, forbidden);
  return forbidden !== undefined;
}

function finishDrop(world: World, mobile: Mobile, item: ItemRecord, place: ItemPlace): void {
  mobile.holding = undefined;
  world.items.move(item, place);
  announceItem(world, item);
  mobile.client?.send(out.dropAccepted());
  // Put in a secure trade's box: both lose their ticks.
  const box =
    place.kind === 'container' ? world.trades.boxAround(world.items.get(place.parent)) : undefined;
  if (box) world.trades.changed(box.serial);
}

/**
 * Whether something may be put on a pile and be one with it. A quest item
 * piles with nothing, nor anything with it; an infused thing only with one
 * infused alike; and two things of different scripted kinds, or with
 * different names of their own, are not one pile though they look alike (a
 * lesser potion and a greater one). Nor does a pile hold more than 60,000.
 */
function pilesWith(world: World, pile: ItemRecord, item: ItemRecord): boolean {
  return (
    pile !== item &&
    world.traits(item.itemId).stackable &&
    pile.itemId === item.itemId &&
    pile.hue === item.hue &&
    !item.data?.questItem &&
    !pile.data?.questItem &&
    item.data?.infused === pile.data?.infused &&
    item.data?.kind === pile.data?.kind &&
    item.data?.name === pile.data?.name &&
    pile.amount + item.amount <= MAX_STACK
  );
}

/** Who alone may see a thing now (a share of a creature's loot) and until when, as words to compare; nothing once its time is up or where anyone may. */
function seenOnlyBy(item: ItemRecord): string {
  const kept = item.data?.props?.['seenBy'] as { serials?: number[]; until?: number } | undefined;
  if (!Array.isArray(kept?.serials)) return 'anyone';
  if (typeof kept.until === 'number' && Date.now() >= kept.until) return 'anyone';
  return `${[...kept.serials].sort((a, b) => a - b).join()} until ${kept.until}`;
}

/** Whether a container is somebody's own, carried by them or by their pet, with nobody else to see into it: not lying in the world, nor in a trade's box. */
function isCarried(world: World, container: ItemRecord): boolean {
  return (
    world.items.rootOf(container)?.kind === 'mobile' &&
    world.trades.boxAround(container) === undefined
  );
}

/** What scripts keep on a thing, but for who may see it, which runs out (`seenOnlyBy`). */
function keptOn(item: ItemRecord): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(item.data?.props ?? {}).filter(
      ([key, value]) => key !== 'seenBy' && value !== undefined,
    ),
  );
}

/**
 * The pile in a container that something put in would join of itself. The
 * player has not chosen it, so it must be alike in all that scripts keep on
 * it too: nothing joins a pile that is blessed, locked down or for sale
 * unless it is so itself, nor, where others may reach, one kept for others to
 * see than it is: in a pack, loot just taken is its owner's like the rest. Nothing
 * joins of itself in what a creature that is nobody's carries: a player
 * vendor's goods are each priced by themselves.
 */
export function pileFor(
  world: World,
  mobile: Mobile,
  container: ItemRecord,
  item: ItemRecord,
): ItemRecord | undefined {
  if (!world.traits(item.itemId).stackable) return undefined;
  const root = world.items.rootOf(container);
  const npc = root?.kind === 'mobile' ? world.mobiles.get(root.serial)?.npc : undefined;
  if (npc && npc.master === undefined) return undefined;
  return world.items
    .childrenOf(container.serial)
    .find(
      (pile) =>
        !pile.fixed &&
        pilesWith(world, pile, item) &&
        seesItem(mobile, pile) &&
        (isCarried(world, container) || seenOnlyBy(pile) === seenOnlyBy(item)) &&
        isDeepStrictEqual(keptOn(pile), keptOn(item)),
    );
}

/**
 * Puts something into a container onto the pile there it would join of itself
 * were `mobile` to drop it in (`pileFor`: gold onto gold), as a script moving
 * it for them does: the pile then holds both, and the thing is gone from
 * wherever it was. Nothing, and nothing moved, where there is no such pile.
 * What the container can hold is the caller's to have asked.
 */
export function joinPileIn(
  world: World,
  mobile: Mobile,
  container: ItemRecord,
  item: ItemRecord,
): ItemRecord | undefined {
  // Never in a secure trade's box: a pile changed there is the trade's own business (joinPile).
  if (world.trades.boxAround(container) !== undefined) return undefined;
  const pile = pileFor(world, mobile, container, item);
  if (!pile) return undefined;
  // Loot somebody has taken is theirs like the rest, as on a drop (joinPile).
  if (isCarried(world, container) && pile.data?.props?.['seenBy'] !== undefined) {
    const { seenBy: _seen, ...props } = pile.data.props;
    world.items.setData(pile, { ...pile.data, props });
  }
  world.items.setAmount(pile, pile.amount + item.amount);
  removeItem(world, item);
  announceItem(world, pile);
  return pile;
}

/** Where an item is to be heard from: its spot on the ground, or where whoever has it stands. */
function spotOf(world: World, item: ItemRecord): { x: number; y: number; z: number } | undefined {
  const seen = new Set<ItemRecord>();
  for (let current = item; !seen.has(current);) {
    seen.add(current);
    const place = current.place;
    if (place.kind === 'world') return place;
    if (place.kind === 'held') return world.mobiles.get(place.by);
    if (place.kind === 'equipped') return world.mobiles.get(place.parent);
    const parent = world.items.get(place.parent);
    if (!parent) return undefined;
    current = parent;
  }
  return undefined;
}

/** Who put something down hears it, from where it went; nobody else does. */
function hearDrop(world: World, mobile: Mobile, id: number | undefined, from: ItemRecord): void {
  const at = id === undefined || !mobile.client ? undefined : spotOf(world, from);
  if (id !== undefined && at) mobile.client?.send(sound(id, at));
}

/**
 * Puts what is held on a pile, which it becomes part of, if what the pile is in can hold it. Put in a container that
 * found it the pile (`into`), it sounds as anything put in that container; put on the pile itself, as the pile.
 */
function joinPile(
  world: World,
  mobile: Mobile,
  item: ItemRecord,
  pile: ItemRecord,
  into?: ItemRecord,
): void {
  const within = pile.place.kind === 'container' ? world.items.get(pile.place.parent) : undefined;
  if (within && refuses(world, mobile, within, item, pile)) return putBack(world, mobile);
  // Onto a pile in a secure trade's box: it is traded as anything put in the box is, and both lose their ticks.
  const box = world.trades.boxAround(within);
  if (box && !world.trades.accepts(mobile, box, item, pile)) return putBack(world, mobile);
  mobile.holding = undefined;
  // Loot somebody has taken is theirs like the rest: what joins it is not to be kept from others' eyes with it.
  if (within && isCarried(world, within) && pile.data?.props?.['seenBy'] !== undefined) {
    const { seenBy: _seen, ...props } = pile.data.props;
    world.items.setData(pile, { ...pile.data, props });
  }
  const own = ownDropSound(item);
  world.items.setAmount(pile, pile.amount + item.amount);
  world.items.delete(item);
  announceItem(world, pile);
  mobile.client?.send(out.dropAccepted());
  if (into) hearDrop(world, mobile, own ?? containerDropSound(into.itemId), into);
  else hearDrop(world, mobile, ownDropSound(pile) ?? DROP_SOUND, pile);
  if (box) world.trades.changed(box.serial);
  if (within) world.itemStored?.(mobile, pile, within);
}

/** Drop request: onto the ground, into a container, onto a stack, or onto oneself. Anything else goes back. */
export function drop(
  world: World,
  mobile: Mobile,
  serial: number,
  x: number,
  y: number,
  z: number,
  target: number,
): void {
  const holding = mobile.holding;
  if (!holding || holding.item.serial !== serial) return;
  const { item } = holding;
  // What was held may be gone meanwhile (used up, or put somewhere by a script): the lift is over.
  if (!stillHeld(world, mobile, item)) return letGo(world, mobile, item);

  if (target === NO_CONTAINER) {
    const map = world.map(mobile.map);
    const inReach = Math.abs(x - mobile.x) <= REACH && Math.abs(y - mobile.y) <= REACH;
    if (!inReach || x < 0 || y < 0 || x >= map.width || y >= map.height)
      return putBack(world, mobile);
    // It comes to rest on what is there to lie on, no higher than they can reach up: the height asked for is only
    // where the client drew it. Staff put things where they will, and without terrain there is nothing to go by.
    const resting =
      mobile.accessLevel > 0
        ? undefined
        : world.restingZ(mobile.map, x, y, mobile.z + DROP_REACH_UP);
    if (resting === null) return putBack(world, mobile);
    // Put down where things already lie, it lies above them; a pile as high as they can reach takes no more.
    const rise =
      resting === undefined
        ? 0
        : world.pileHeight(mobile.map, x, y, resting, mobile.z + DROP_REACH_UP);
    if (rise === null) return putBack(world, mobile);
    const height = resting !== undefined ? resting + rise : Math.max(-128, Math.min(127, z));
    // Nor into a wall, a pillar, a closed door or a slope of ground standing where it would lie, on top of any pile.
    if (resting !== undefined && !world.roomToLie(mobile.map, x, y, height, item.itemId))
      return putBack(world, mobile);
    // Nothing is passed through a wall.
    if (!world.sees(mobile, { x, y, z: height + 1 })) return putBack(world, mobile);
    const forbidden = world.forbidden?.('drop', mobile, item);
    if (forbidden !== undefined) {
      out.tellRefusal(mobile.client, forbidden);
      return putBack(world, mobile);
    }
    finishDrop(world, mobile, item, { kind: 'world', map: mobile.map, x, y, z: height });
    hearDrop(world, mobile, ownDropSound(item) ?? DROP_SOUND, item);
    world.itemDropped?.(mobile, item);
    return;
  }

  // Dropped on another player: a secure trade between them, with this in it.
  const receiver = target === mobile.serial ? undefined : world.mobiles.get(target);
  if (receiver && !receiver.npc && !mobile.npc) {
    const near =
      receiver.map === mobile.map &&
      Math.abs(receiver.x - mobile.x) <= 2 &&
      Math.abs(receiver.y - mobile.y) <= 2;
    if (!near) return putBack(world, mobile);
    mobile.holding = undefined;
    if (!world.trades.offer(mobile, receiver, item)) {
      mobile.holding = holding;
      return putBack(world, mobile);
    }
    mobile.client?.send(out.dropAccepted());
    return;
  }
  // Dropped on a creature: theirs if they will have it, which uses one up.
  if (receiver) {
    const near =
      receiver.map === mobile.map &&
      Math.abs(receiver.x - mobile.x) <= REACH &&
      Math.abs(receiver.y - mobile.y) <= REACH;
    if (
      !near ||
      putForbidden(world, mobile, item, receiver) ||
      !world.mobileReceives?.(mobile, receiver, item)
    )
      return putBack(world, mobile);
    // A script that took it whole and put it somewhere itself (a player vendor's pack), or used it all up, has done with it.
    if (item.place.kind !== 'held' || !world.items.get(item.serial)) {
      mobile.holding = undefined;
      mobile.client?.send(out.dropAccepted());
      return;
    }
    if (item.amount > 1) {
      world.items.setAmount(item, item.amount - 1);
      return putBack(world, mobile);
    }
    mobile.holding = undefined;
    world.items.delete(item);
    mobile.client?.send(out.dropAccepted());
    return;
  }

  // Dropping on yourself means "put it in my pack".
  let onto = target === mobile.serial ? backpackOf(world, mobile) : world.items.get(target);
  const placed = target !== mobile.serial && x !== 0xffff;
  let spot = placed ? { x, y } : spotIn();
  if (!onto || onto === item || !canReach(world, mobile, onto)) return putBack(world, mobile);

  // What it is dropped onto may have a use for it: a spellbook takes a scroll and writes the spell in.
  const taken = world.itemReceives?.(mobile, onto, item);
  if (taken !== undefined) {
    if (!taken) return putBack(world, mobile);
    // A script that took it whole and put it somewhere itself (into the container an add-on's other piece is) has done with it.
    if (item.place.kind !== 'held' || !world.items.get(item.serial)) {
      mobile.holding = undefined;
      mobile.client?.send(out.dropAccepted());
      // Put in a container, it is heard as anything put in that container is.
      const into =
        item.place.kind === 'container' && world.items.get(item.serial)
          ? world.items.get(item.place.parent)
          : undefined;
      if (into)
        hearDrop(world, mobile, ownDropSound(item) ?? containerDropSound(into.itemId), into);
      return;
    }
    // One is used up; the rest of a pile goes back where it was.
    if (item.amount > 1) {
      world.items.setAmount(item, item.amount - 1);
      return putBack(world, mobile);
    }
    mobile.holding = undefined;
    world.items.delete(item);
    mobile.client?.send(out.dropAccepted());
    return;
  }

  // Put in at no place of its own, as when dropped on a closed bag or on oneself, it joins a pile of the same there.
  const isContainer = world.traits(onto.itemId).container;
  let pile = isContainer && !placed ? pileFor(world, mobile, onto, item) : undefined;
  if (putForbidden(world, mobile, item, onto, pile)) return putBack(world, mobile);
  if (!isContainer) {
    if (pilesWith(world, onto, item)) return joinPile(world, mobile, item, onto);
    // Dropped on some other item inside a container: it goes in beside it.
    const beside = onto.place.kind === 'container' ? world.items.get(onto.place.parent) : undefined;
    if (!beside) return putBack(world, mobile);
    onto = beside;
    spot = spotIn();
    pile = pileFor(world, mobile, onto, item);
    if (putForbidden(world, mobile, item, onto, pile)) return putBack(world, mobile);
  }

  // A container cannot be put inside itself.
  if (world.items.isWithin(onto, item)) return putBack(world, mobile);
  if (pile) return joinPile(world, mobile, item, pile, onto);
  if (refuses(world, mobile, onto, item)) return putBack(world, mobile);
  // Into a secure trade's box, or something in it: only what may be traded, and what both could carry.
  const tradeBox = world.trades.boxAround(onto);
  if (tradeBox && !world.trades.accepts(mobile, tradeBox, item)) return putBack(world, mobile);
  finishDrop(world, mobile, item, { kind: 'container', parent: onto.serial, ...spot });
  hearDrop(world, mobile, ownDropSound(item) ?? containerDropSound(onto.itemId), onto);
  world.itemStored?.(mobile, item, onto);
}

/** Equip request. The layer comes from the item's traits when client data is loaded, not from the client. */
export function equip(
  world: World,
  mobile: Mobile,
  serial: number,
  requestedLayer: number,
  target: number,
): void {
  const holding = mobile.holding;
  if (!holding || holding.item.serial !== serial) return;
  const { item } = holding;
  // What was held may be gone meanwhile (used up, or put somewhere by a script): the lift is over.
  if (!stillHeld(world, mobile, item)) return letGo(world, mobile, item);

  const known = world.traits(item.itemId).layer;
  const layer = world.tileData ? known : known || requestedLayer;
  const wearable = layer >= 1 && layer <= Layer.lastWorn && !FIXED_LAYERS.includes(layer);
  // Onto someone else's paperdoll: only a creature its system lets them dress (a mannequin or vendor, by its owner), which
  // wears it as it would wear it itself; the system has said whether the thing may go on it.
  if (target !== mobile.serial) {
    const wearer = world.mobiles.get(target);
    if (
      !wearer ||
      !wearable ||
      world.items.equippedOn(wearer.serial, layer) ||
      !reachesOnto(world, mobile, item, wearer.serial, true)
    )
      return putBack(world, mobile);
    const problem =
      handsProblem(world, wearer, item, layer) ?? strengthProblem(world, wearer, item);
    if (problem) {
      mobile.client?.send(out.clilocMessage(problem, 0x3b2, mobile.serial));
      return putBack(world, mobile);
    }
    finishDrop(world, mobile, item, { kind: 'equipped', parent: wearer.serial, layer });
    world.itemEquipped?.(wearer, item);
    return;
  }
  if (!wearable || world.items.equippedOn(mobile.serial, layer)) {
    return putBack(world, mobile);
  }
  const forbidden = world.forbidden?.('equip', mobile, item);
  if (forbidden !== undefined) {
    out.tellRefusal(mobile.client, forbidden);
    return putBack(world, mobile);
  }
  const problem = handsProblem(world, mobile, item, layer) ?? strengthProblem(world, mobile, item);
  if (problem) {
    mobile.client?.send(out.clilocMessage(problem, 0x3b2, mobile.serial));
    return putBack(world, mobile);
  }
  finishDrop(world, mobile, item, { kind: 'equipped', parent: mobile.serial, layer });
  world.itemEquipped?.(mobile, item);
}

/**
 * Why something cannot be taken in hand, as the number of the client's own
 * words for it. A weapon too heavy for the arm is refused; a weapon that
 * needs both hands leaves neither free; and with a weapon in one hand the
 * other takes a shield or a light, never a second weapon. Staff are held
 * only to having two hands.
 */
function handsProblem(
  world: World,
  mobile: Mobile,
  item: ItemRecord,
  layer: number,
): number | undefined {
  if (layer !== Layer.oneHanded && layer !== Layer.twoHanded) return undefined;
  const weapon = world.weaponOf(item);
  // "You are not strong enough to equip that." The strength a weapon needs is its era's
  // (from Mondain's Legacy on its own again, where it changed).
  const later = atLeast(world.era, 'aos');
  let needs =
    weapon && later && weapon.aos
      ? ((atLeast(world.era, 'ml') ? weapon.aos.ml?.strength : undefined) ?? weapon.aos.strength)
      : weapon?.strength;
  // From Age of Shadows on, Lower Requirements takes its share off (game/items/item-properties.ts).
  const lower = later
    ? (item.data?.props?.['properties'] as Record<string, unknown> | undefined)?.[
        'lowerRequirements'
      ]
    : undefined;
  if (needs && typeof lower === 'number')
    needs = Math.trunc((needs * (100 - Math.min(100, Math.max(0, lower)))) / 100);
  if (needs && mobile.accessLevel === 0 && mobile.str < needs) return 500213;
  const other = world.items.equippedOn(
    mobile.serial,
    layer === Layer.oneHanded ? Layer.twoHanded : Layer.oneHanded,
  );
  if (!other || !world.weaponOf(other)) return undefined;
  // "You already have something in both hands."
  if (layer === Layer.oneHanded) return 500214;
  // "You can only wield one weapon at a time."
  return weapon ? 500215 : undefined;
}

/**
 * "You are not strong enough to equip that.": a piece of armour or a shield
 * that asks more strength than its wearer has (`world.armourStrengthOf`).
 * Staff wear what they will. A weapon's is asked with the hands (above).
 */
function strengthProblem(world: World, mobile: Mobile, item: ItemRecord): number | undefined {
  if (mobile.accessLevel > 0 || world.weaponOf(item)) return undefined;
  const needs = world.armourStrengthOf(item);
  return needs !== undefined && mobile.str < needs ? 500213 : undefined;
}

/**
 * For a world as it is loaded, before anyone is in it: a weapon for both hands
 * that was saved in one of them (they were once held so) is put in both, and a
 * shield or light held beside it goes to its owner's pack. With no pack to take
 * it, things stay as they are. How many weapons were moved.
 */
export function holdInBothHands(world: World): number {
  let moved = 0;
  for (const item of [...world.items.all()]) {
    const { place } = item;
    if (place.kind !== 'equipped' || place.layer !== Layer.oneHanded) continue;
    if (!HELD_IN_BOTH.has(item.itemId)) continue;
    const beside = world.items.equippedOn(place.parent, Layer.twoHanded);
    if (beside) {
      const pack = world.items.equippedOn(place.parent, Layer.backpack);
      if (!pack) continue;
      world.items.move(beside, { kind: 'container', parent: pack.serial, x: 75, y: 75 });
    }
    world.items.move(item, { ...place, layer: Layer.twoHanded });
    moved++;
  }
  return moved;
}

function wear(
  world: World,
  character: CharacterRecord,
  itemId: number,
  layer: number,
  hue = 0,
): ItemRecord {
  return world.items.create(itemId, { kind: 'equipped', parent: character.serial, layer }, 1, hue);
}

function clothe(world: World, character: CharacterRecord): ItemRecord {
  wear(world, character, ItemId.shirt, Layer.shirt, 0x1bb);
  wear(world, character, ItemId.pants, Layer.pants, 0x1f8);
  wear(world, character, ItemId.shoes, Layer.shoes);
  return wear(world, character, ItemId.backpack, Layer.backpack);
}

/**
 * What a new character is made with: the hair and beard it chose, and an empty
 * pack. What it starts with besides, its clothes, gold and the things of its
 * skills, is the game's to give (game/items/starting-kits.ts).
 */
export function dressNewCharacter(
  world: World,
  character: CharacterRecord,
  looks: { hair: { itemId: number; hue: number }; beard: { itemId: number; hue: number } },
): void {
  wear(world, character, ItemId.backpack, Layer.backpack);
  const { hair, beard } = looks;
  if (hair.itemId !== 0) wear(world, character, hair.itemId, Layer.hair, hair.hue);
  if (beard.itemId !== 0) wear(world, character, beard.itemId, Layer.facialHair, beard.hue);
}

/**
 * A character with no items at all was made before items existed (or its
 * items were lost with a deleted world save). It gets clothes and an empty
 * pack, but not the starting gold, so this can never be used to mint money.
 */
export function outfitIfBare(world: World, character: CharacterRecord): void {
  if (world.items.childrenOf(character.serial).length === 0) clothe(world, character);
}
