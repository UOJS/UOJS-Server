import { mobileStatus, systemMessage, type StatusFigures } from '../network/outgoing/world.ts';
import { armourRating } from './armour.ts';
import { atLeast } from './eras.ts';
import { Layer, type ItemRecord } from './item.ts';
import { ItemId } from './item-traits.ts';
import type { Mobile } from './mobile.ts';
import { carriedWeight, carryLimit } from './weight.ts';
import type { World } from './world.ts';

/**
 * A player's status bar: the one place that says what goes on it, so the gold
 * armour and weight it shows are always worked out the same way. It is sent again
 * whenever something it shows may have changed: by the world itself when what they
 * carry does (`burdenChanged`), and by its callers for the rest.
 */

/** Every pile of gold in a container, however deeply nested. */
export function goldIn(
  world: World,
  container: ItemRecord | undefined,
): { piles: ItemRecord[]; total: number } {
  const piles: ItemRecord[] = [];
  const look = (inside: ItemRecord, depth: number): void => {
    for (const item of world.items.childrenOf(inside.serial)) {
      if (item.itemId === ItemId.gold) piles.push(item);
      else if (depth < 16 && world.traits(item.itemId).container) look(item, depth + 1);
    }
  };
  if (container) look(container, 0);
  return { piles, total: piles.reduce((sum, pile) => sum + pile.amount, 0) };
}

/** Gold a character has on them: what is in their pack, not what is in the bank. */
export function carriedGold(world: World, mobile: Mobile): number {
  return goldIn(world, world.items.equippedOn(mobile.serial, Layer.backpack)).total;
}

/**
 * The control slots a player's pets and summoned creatures take up, and the
 * most they have, as whoever keeps pets says (the "pets" service: `handsFull`
 * and `hands`). Nothing where no one keeps them; the bar then reads none of five.
 */
export function followersOf(
  world: World,
  mobile: Mobile,
): { followers?: number; followersMax?: number } {
  const pets = world.services.get('pets') as
    { handsFull?(who: unknown): number; hands?: number } | undefined;
  if (!pets?.handsFull || !world.handleOf) return {};
  const followers = pets.handsFull(world.handleOf(mobile));
  return {
    ...(Number.isFinite(followers) ? { followers } : {}),
    ...(typeof pets.hands === 'number' ? { followersMax: pets.hands } : {}),
  };
}

/** Sends a player their own status bar. */
export function sendStatus(world: World, mobile: Mobile): void {
  const client = mobile.client;
  if (!client) return;
  mobile.weight = carriedWeight(world, mobile);
  const gold = carriedGold(world, mobile);
  const limit = carryLimit(world, mobile);
  // What the bar shows of armour and damage is the era's rules' to say: a rating before Age of Shadows, resistances from it on.
  const rules = world.services.get('combat-rules') as
    { status?(who: unknown): Partial<StatusFigures> } | undefined;
  const shown = rules?.status && world.handleOf ? rules.status(world.handleOf(mobile)) : undefined;
  // Tithing points, where Chivalry keeps them.
  const chivalry = world.services.get('chivalry') as
    { tithingOf?(who: unknown): number } | undefined;
  const tithing =
    chivalry?.tithingOf && world.handleOf ? chivalry.tithingOf(world.handleOf(mobile)) : undefined;
  client.send(
    mobileStatus(
      mobile,
      {
        gold,
        armour: armourRating(world, mobile),
        weight: mobile.weight,
        maxWeight: limit,
        ...followersOf(world, mobile),
        ...shown,
        ...(tithing !== undefined ? { tithing } : {}),
      },
      client.version,
      atLeast(world.era, 'ml'),
      atLeast(world.era, 'aos'),
    ),
  );
  // That said all there is to say: nothing that changed before it is still to be told. Nor is what the rules
  // themselves changed as they were asked, which would otherwise ask them again without end.
  mobile.burdenShown = { weight: mobile.weight, gold, limit };
  stale.get(world)?.delete(mobile);
  // Said once on becoming overloaded, not on every change while they stay so.
  const over = mobile.weight > limit && !mobile.dead && mobile.accessLevel === 0;
  if (over && !mobile.overloaded)
    client.send(
      systemMessage(
        `You are carrying too much: ${mobile.weight} of ${limit} stones. Every step will tire you.`,
      ),
    );
  mobile.overloaded = over;
}

/** Players whose things have changed and whose status bars are still to be looked at, by world. */
const stale = new WeakMap<World, Set<Mobile>>();

/**
 * What a container holds, or what a mobile has on, has changed (`serial` is the
 * container's or the mobile's): if a player has it on them, their weight and gold
 * are worked out again when the work in hand is done, so that a hundred things
 * moved make one status bar and not a hundred. It is sent only if either is other
 * than it last showed, and not at all if it has been sent since. What is in the
 * bank is not on them.
 */
export function burdenChanged(world: World, serial: number): void {
  let carrier = serial;
  const visited = new Set<number>();
  for (let item = world.items.get(serial); item; item = world.items.get(carrier)) {
    const { place } = item;
    if (place.kind === 'world' || visited.has(item.serial)) return;
    visited.add(item.serial);
    if (place.kind === 'equipped' && place.layer > Layer.lastWorn && !item.trade) return;
    carrier = place.kind === 'held' ? place.by : place.parent;
  }
  const mobile = world.mobiles.get(carrier);
  if (!mobile?.client) return;
  let waiting = stale.get(world);
  if (!waiting) {
    stale.set(world, (waiting = new Set()));
    queueMicrotask(() => settle(world));
  }
  waiting.add(mobile);
}

/** Sends their status bars to those whose weight or gold is no longer what theirs shows. */
function settle(world: World): void {
  const waiting = [...(stale.get(world) ?? [])];
  stale.delete(world);
  for (const mobile of waiting) {
    // One who has left, or is still coming in (and is sent it as they arrive), is not told.
    if (!mobile.client || mobile.entering || world.mobiles.get(mobile.serial) !== mobile) continue;
    try {
      // What tires them goes by it, told or not.
      mobile.weight = carriedWeight(world, mobile);
      if (
        mobile.weight !== mobile.burdenShown?.weight ||
        carriedGold(world, mobile) !== mobile.burdenShown.gold
      )
        sendStatus(world, mobile);
    } catch (error) {
      // Nothing waits on this to catch what a script's rules throw.
      world.trouble?.(`the status bar of ${mobile.name}`, error);
    }
  }
}
