import { mobileStatus, systemMessage, type StatusFigures } from '../network/outgoing/world.ts';
import { armourRating } from './armour.ts';
import { atLeast } from './eras.ts';
import { Layer, type ItemRecord } from './item.ts';
import { ItemId } from './item-traits.ts';
import type { Mobile } from './mobile.ts';
import { carriedWeight, maxWeight } from './weight.ts';
import type { World } from './world.ts';

/**
 * A player's status bar: the one place that says what goes on it, so the gold
 * armour and weight it shows are always worked out the same way. It is sent again
 * whenever something it shows may have changed (see the callers).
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
  const limit = maxWeight(mobile, world.era);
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
        gold: carriedGold(world, mobile),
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
