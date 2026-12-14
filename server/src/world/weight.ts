import { atLeast, type EraKey } from './eras.ts';
import { Layer, type ItemRecord } from './item.ts';
import { ItemId, pileOf } from './item-traits.ts';
import type { Mobile } from './mobile.ts';
import type { World } from './world.ts';

/**
 * How heavy things are and what follows from it. The numbers are the pre-AOS
 * game's, because weight is felt by players: what a character can carry is
 * part of how the game plays.
 *
 * - An item weighs what the client's tiledata says, in stones; a pile is
 *   rounded up. Gold is the exception, at fifty coins to the stone (a
 *   hundred and fifty from Mondain's Legacy on); and from High Seas
 *   (Publish 69: "full potions weight 2 stones and empty bottles weight 1
 *   stone") a full potion two. The game's scripts say where a graphic
 *   weighs otherwise (`world.graphicWeight`: the "item-weights" system's
 *   reagents, ingots and arrows at a tenth of a stone). A script may give one
 *   thing a weight of its own (`weight` in its data).
 * - A character can carry 40 stones plus three and a half per point of
 *   strength. Nothing stops them picking up more: what an overloaded
 *   character pays is stamina, with every step, until they cannot move. A
 *   script may have someone carry more or less (the "carry" adjustment).
 * - A container holds at most 125 things and 400 stones, counting what is in
 *   the containers inside it; from Mondain's Legacy on a player's own
 *   backpack holds 550 stones, and from High Seas (Publish 68's fifth more
 *   bank storage) the bank box itself 150 things. What a container holds weighs less where a
 *   script has said so (`weightReduction` in its data, in a hundred: a
 *   quiver's). The bank box, and so anything in it, has no
 *   weight limit. A script may have one thing count as more things than one
 *   (`items` in its data): a bulk order book, one more for every five deeds;
 *   and a container of its own hold more things, or fewer (`holdsItems`).
 *
 * Weights are worked out when asked for, not kept up to date on every item:
 * a character carries at most a few hundred things, and the answer is cached
 * on the mobile each time their status bar is sent (which is whenever what
 * they carry changes).
 */

/** A character's own body counts toward what the status bar shows and what tires them. */
export const BODY_WEIGHT = 14;
/** How far over the limit a character may be before it costs stamina. */
const OVERLOAD_ALLOWANCE = 4;
export const MAX_CONTAINER_ITEMS = 125;
/** What the bank box itself holds from High Seas on: a fifth more. */
export const HS_BANK_ITEMS = 150;
export const MAX_CONTAINER_WEIGHT = 400;
/** What a player's own backpack holds from Mondain's Legacy on. */
export const ML_BACKPACK_WEIGHT = 550;
const GOLD_WEIGHT = 0.02;
const ML_GOLD_WEIGHT = 0.02 / 3;
/** A step in this many costs a point of stamina even when carrying little. */
const STEPS_PER_STAMINA = 16;
const STEPS_PER_STAMINA_MOUNTED = 48;
/** From Stygian Abyss on: a step in ten, ridden or not. */
const STEPS_PER_STAMINA_SA = 10;

/** The bottles of the potions (night sight to explosion), which weigh two stones full from High Seas' Publish 69. */
const POTION_BOTTLES = { from: 0x0f06, to: 0x0f0d, weight: 2 } as const;

/** What one of an item graphic weighs, in stones. */
export function unitWeight(world: World, itemId: number): number {
  if (itemId === ItemId.gold) return atLeast(world.era, 'ml') ? ML_GOLD_WEIGHT : GOLD_WEIGHT;
  if (itemId >= POTION_BOTTLES.from && itemId <= POTION_BOTTLES.to && atLeast(world.era, 'hs'))
    return POTION_BOTTLES.weight;
  // The game's scripts say where a graphic weighs otherwise than tiledata has it: a reagent, an ingot or an arrow a tenth.
  const scripted = world.graphicWeight?.(itemId);
  if (scripted !== undefined) return scripted;
  const listed = world.tileData?.itemWeight(itemId) ?? 0;
  // Tiledata leaves many things at 0 and marks some 255; either way the game treats them as one stone.
  return listed === 0 || listed === 255 ? 1 : listed;
}

/** What an item weighs by itself: a pile counts every one in it, rounded up to whole stones. */
export function pileWeight(world: World, item: ItemRecord): number {
  const amount = pileOf(item);
  // A script may give one thing a weight of its own: a potion keg is heavier the fuller it is.
  const own = item.data?.props?.['weight'];
  return Math.ceil(
    (typeof own === 'number' && own >= 0 ? own : unitWeight(world, item.itemId)) * amount,
  );
}

/** How many things an item counts as, toward what a container holds: one, or what a script has said (`items` in its data). */
export function countOf(item: ItemRecord): number {
  const own = item.data?.props?.['items'];
  return typeof own === 'number' && own > 1 ? Math.floor(own) : 1;
}

/** What is inside a container, however deep: its weight and how many things it is. */
export function contentsOf(
  world: World,
  container: { serial: number },
): { weight: number; items: number } {
  let items = 0;
  // Accumulate each container's contents before applying its weight reduction and passing its weight up.
  const visited = new Set([container.serial]);
  const frame = (serial: number) => ({
    children: world.items.childrenOf(serial).values(),
    weight: 0,
  });
  const stack = [{ ...frame(container.serial), container: world.items.get(container.serial) }];
  while (stack.length > 0) {
    const current = stack.at(-1)!;
    const child = current.children.next().value;
    if (child) {
      if (visited.has(child.serial)) continue;
      visited.add(child.serial);
      items += countOf(child);
      current.weight += pileWeight(world, child);
      stack.push({ ...frame(child.serial), container: child });
      continue;
    }
    const weight = lighter(current.container, current.weight);
    stack.pop();
    const parent = stack.at(-1);
    if (!parent) return { weight, items };
    parent.weight += weight;
  }
  return { weight: 0, items };
}

/** What a container's contents weigh after its weight reduction, in whole stones. */
function lighter(container: ItemRecord | undefined, weight: number): number {
  const cut = container?.data?.props?.['weightReduction'];
  return typeof cut === 'number' && cut > 0 ? weight - Math.trunc((weight * cut) / 100) : weight;
}

/**
 * Everything a character is carrying, with their own body: what they wear,
 * their pack, what is on their cursor, and what they have put in a secure
 * trade's box, which is still theirs, and on them, until the trade is done.
 */
export function carriedWeight(
  world: World,
  mobile: { serial: number; holding?: Mobile['holding'] },
): number {
  let weight = BODY_WEIGHT;
  for (const item of world.items.childrenOf(mobile.serial)) {
    if (item.place.kind !== 'equipped') continue;
    // A trade's box is the window's own and weighs nothing; what lies in it does.
    if (item.trade) weight += contentsOf(world, item).weight;
    // The bank is somewhere else, not on the character's back.
    if (item.place.layer > Layer.lastWorn) continue;
    weight += pileWeight(world, item) + contentsOf(world, item).weight;
  }
  const held = mobile.holding?.item;
  if (held) weight += pileWeight(world, held) + contentsOf(world, held).weight;
  return weight;
}

/**
 * The most a character carries without being overloaded: 40 stones and 3.5 a
 * point of strength, and from Mondain's Legacy on 100 for a human (the race's
 * strength of back). Without an era, the older rule.
 */
export function maxWeight(
  mobile: { str: number; race?: string; body?: number },
  era?: EraKey,
): number {
  const human = (mobile.race ?? (HUMAN_BODIES.has(mobile.body ?? 400) ? 'human' : '')) === 'human';
  const base = era !== undefined && atLeast(era, 'ml') && human ? 100 : 40;
  return base + Math.floor(3.5 * mobile.str);
}

/** The most someone carries without being overloaded, as the shard's scripts would have it (the "carry" adjustment). */
export function carryLimit(world: World, mobile: Mobile): number {
  const usual = maxWeight(mobile, world.era);
  const now = world.adjusted?.('carry', mobile, undefined, usual) ?? usual;
  // The status bar has room for no more.
  return Math.min(0xffff, Math.max(0, Math.floor(now)));
}

/** The bodies of the living and dead human: a record without its race goes by them. */
const HUMAN_BODIES = new Set([400, 401, 402, 403]);

/** The most a container holds, in stones: its own limit if a script gave it one, else 400, or 550 for a player's own backpack from Mondain's Legacy on. */
export function weightLimit(world: World, container: ItemRecord): number {
  const own = container.data?.holds;
  if (own !== undefined) return own;
  const place = container.place;
  if (atLeast(world.era, 'ml') && place.kind === 'equipped' && place.layer === Layer.backpack) {
    const owner = world.mobiles.get(place.parent);
    if (owner && !owner.npc) return ML_BACKPACK_WEIGHT;
  }
  return MAX_CONTAINER_WEIGHT;
}

/**
 * The most things a container holds: 125, or from High Seas on 150 for the
 * bank box itself; less for a bank box the shard's scripts limit by its
 * owner's account (`world.accountLimits`: Endless Journey's free accounts).
 * One a script has given a number of its own holds that many.
 */
export function itemLimit(world: World, container: ItemRecord): number {
  const place = container.place;
  const own = container.data?.holdsItems;
  if (place.kind === 'equipped' && place.layer === Layer.bank) {
    const owner = world.mobiles.get(place.parent);
    const limited = owner ? world.accountLimits?.bankItems?.(owner) : undefined;
    if (limited !== undefined) return limited;
    if (atLeast(world.era, 'hs')) return own ?? HS_BANK_ITEMS;
  }
  return own ?? MAX_CONTAINER_ITEMS;
}

/** Whether a container is the bank box or inside it, where weight is not counted. */
function inBank(world: World, container: ItemRecord): boolean {
  let current: ItemRecord | undefined = container;
  const visited = new Set<ItemRecord>();
  while (current && !visited.has(current)) {
    visited.add(current);
    const place: ItemRecord['place'] = current.place;
    if (place.kind === 'equipped') return place.layer === Layer.bank;
    current = place.kind === 'container' ? world.items.get(place.parent) : undefined;
  }
  return false;
}

/**
 * Why a container cannot take something more, or undefined if it can. The
 * limits apply to the container and to every container it is inside.
 * `joinsStack` is for things that merge into a pile already there, which adds
 * weight but not another item.
 */
export function holdProblem(
  world: World,
  container: ItemRecord,
  adding: { weight: number; items: number },
  joinsStack = false,
): string | undefined {
  const weighed = !inBank(world, container);
  let current: ItemRecord | undefined = container;
  const visited = new Set<ItemRecord>();
  while (current) {
    if (visited.has(current)) return 'That container cannot hold more items.';
    visited.add(current);
    const inside = contentsOf(world, current);
    if (!joinsStack && inside.items + adding.items > itemLimit(world, current))
      return 'That container cannot hold more items.';
    if (weighed && inside.weight + adding.weight > weightLimit(world, current))
      return 'That container cannot hold more weight.';
    current =
      current.place.kind === 'container' ? world.items.get(current.place.parent) : undefined;
  }
  return undefined;
}

/** What a pile grows by when an item joins it: each pile is rounded up to whole stones by itself, so one coin more may add none, and it is no other thing. */
export function growthOf(
  world: World,
  pile: ItemRecord,
  item: ItemRecord,
): { weight: number; items: number } {
  const grown = pileWeight(world, { ...pile, amount: pile.amount + item.amount });
  return { weight: grown - pileWeight(world, pile), items: 0 };
}

/** What an item would add to a container: itself and everything in it. */
export function burdenOf(world: World, item: ItemRecord): { weight: number; items: number } {
  const inside = contentsOf(world, item);
  return { weight: pileWeight(world, item) + inside.weight, items: inside.items + countOf(item) };
}

/**
 * What a step costs in stamina. Returns the stamina afterwards and, when the
 * character is too tired to take the step at all, the reason to tell them.
 *
 * Overloaded, each step costs 5 plus one for every 25 stones over (a third
 * of it when riding), doubled when running. Otherwise a step in sixteen costs
 * a point (one in forty-eight when riding), and a character down to their
 * last tenth loses one more with every step. From Stygian Abyss on a step in
 * ten costs a point, ridden or not, and the last tenth costs nothing more.
 * `limit` is what they carry without being overloaded, where that is not the
 * usual (`carryLimit`).
 * The reasons are the client's own words ("#" and the line's number): 500109,
 * too fatigued for the weight; 500108, the mount too fatigued; 500110, too
 * fatigued to move.
 */
export function stepCost(
  mobile: Mobile,
  running: boolean,
  mounted = false,
  era?: EraKey,
  limit = maxWeight(mobile, era),
): { stam: number; refused?: string } {
  if (mobile.dead || mobile.accessLevel > 0 || mobile.npc) return { stam: mobile.stam };
  const sa = era !== undefined && atLeast(era, 'sa');
  let stam = mobile.stam;
  const over = mobile.weight - (limit + OVERLOAD_ALLOWANCE);
  if (over > 0) {
    stam = Math.max(
      0,
      stam - Math.trunc((5 + Math.floor(over / 25)) / (mounted ? 3 : 1)) * (running ? 2 : 1),
    );
    // "You are too fatigued to move, because you are carrying too much weight!"
    if (stam === 0) return { stam, refused: '#500109' };
  }
  if (!sa && (stam * 100) / Math.max(mobile.stamMax, 1) < 10) stam = Math.max(0, stam - 1);
  // "Your mount is too fatigued to move." / "You are too fatigued to move."
  if (stam === 0) return { stam, refused: mounted ? '#500108' : '#500110' };
  const steps = sa ? STEPS_PER_STAMINA_SA : mounted ? STEPS_PER_STAMINA_MOUNTED : STEPS_PER_STAMINA;
  if (++mobile.stepsTaken % steps === 0) stam = Math.max(0, stam - 1);
  return { stam };
}
