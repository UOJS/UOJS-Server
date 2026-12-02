import { Layer, type ItemRecord } from './item.ts';
import { Skill, skillPoints } from './skills.ts';
import type { Mobile } from './mobile.ts';
import type { World } from './world.ts';

/**
 * What armour does, worked out in one place: how much of a blow it takes
 * (combat), the rating shown on the status bar, and how much it slows mana.
 * The proportions are the pre-AOS game's.
 */

/**
 * Where a blow lands, how often, and how much of an armour rating counts
 * there. A hit to the chest is likeliest and chest armour counts for most.
 * These are the pre-AOS proportions. (The arms are struck a little less often
 * than the head, yet armour there counts for a little more: that is how the
 * game has it.)
 */
export const HIT_LOCATIONS: readonly {
  chance: number;
  scalar: number;
  layers: readonly number[];
}[] = [
  { chance: 0.07, scalar: 0.07, layers: [10] }, // neck
  { chance: 0.07, scalar: 0.07, layers: [7] }, // hands
  { chance: 0.14, scalar: 0.15, layers: [19] }, // arms
  { chance: 0.15, scalar: 0.14, layers: [6] }, // head
  { chance: 0.22, scalar: 0.22, layers: [24, 23, 4] }, // legs
  { chance: 0.35, scalar: 0.35, layers: [13, 17, 22, 5] }, // chest
];

/** The best armour worn on each part of the body, in the order of HIT_LOCATIONS. */
function wornArmour(
  world: World,
  mobile: Mobile,
): { rating: number; itemId: number | undefined; scalar: number; item?: ItemRecord }[] {
  return HIT_LOCATIONS.map((location) => {
    let best: { rating: number; itemId: number | undefined; scalar: number; item?: ItemRecord } = {
      rating: 0,
      itemId: undefined,
      scalar: location.scalar,
    };
    for (const layer of location.layers) {
      const worn = world.items.equippedOn(mobile.serial, layer);
      const rating = (worn && world.armourOf(worn)) ?? 0;
      if (worn && rating > best.rating)
        best = { rating, itemId: worn.itemId, scalar: location.scalar, item: worn };
    }
    return best;
  });
}

/** The shield a mobile holds, if any: armour in the hand that weapons needing two hands also take. */
export function shieldOf(
  world: World,
  mobile: Mobile,
): { item: ItemRecord; base: number } | undefined {
  if (mobile.npc) return undefined;
  const item = world.items.equippedOn(mobile.serial, Layer.twoHanded);
  const base = item && !world.weaponOf(item) ? world.armourOf(item) : undefined;
  return item && base ? { item, base } : undefined;
}

/**
 * What a shield is worth to the one holding it. A shield is only as good as
 * the arm behind it: its rating counts in proportion to Parrying, in full at
 * twice the skill of a grandmaster, and is worth one point to anybody.
 */
export function shieldRating(world: World, mobile: Mobile): number {
  const shield = shieldOf(world, mobile);
  return shield ? (skillPoints(mobile, Skill.parrying) * shield.base) / 200 + 1 : 0;
}

/** The best armour on one part of the body, by its place in HIT_LOCATIONS: its own rating, not its share. */
export function armourAt(world: World, mobile: Mobile, location: number): number {
  return mobile.npc ? 0 : (wornArmour(world, mobile)[location]?.rating ?? 0);
}

/**
 * A mobile's armour taken as a whole: each piece counted for the share of the
 * body it covers, a shield for what it is worth in their hands, and whatever
 * magic adds. A creature has only its hide.
 */
export function armourValue(world: World, mobile: Mobile): number {
  if (mobile.npc) return (mobile.npc.definition.armor ?? 0) + mobile.armourBonus;
  return (
    wornArmour(world, mobile).reduce((sum, piece) => sum + piece.rating * piece.scalar, 0) +
    shieldRating(world, mobile) +
    mobile.armourBonus +
    wornVirtualArmour(world, mobile)
  );
}

/** What is added to a rating by clothing that is no armour, merely by being worn (`virtualArmour` in its data): ServUO's VirtualArmorMod, as a veteran's reward cloak gives. */
function wornVirtualArmour(world: World, mobile: Mobile): number {
  let sum = 0;
  for (const item of world.items.childrenOf(mobile.serial)) {
    const added = item.place.kind === 'equipped' ? item.data?.props?.['virtualArmour'] : undefined;
    if (typeof added === 'number') sum += added;
  }
  return sum;
}

/** The armour rating the status bar shows. */
export function armourRating(world: World, mobile: Mobile): number {
  return Math.floor(armourValue(world, mobile));
}

/**
 * Seconds added to each point of mana by what is worn. Metal gets in the way
 * of meditation: every piece counts for its share of the body, a shield for
 * its whole rating, and the sum is quartered. Leather does not count at all
 * and studded leather counts half; which is which comes with the armour data.
 */
export function meditationPenalty(world: World, mobile: Mobile, withShield = true): number {
  if (mobile.npc) return 0;
  // From Age of Shadows on, armour that is Mage Armor, or that channels spells, does not get in the way (game/items/item-properties.ts).
  const hinders = (item: ItemRecord | undefined): number => {
    if (!item) return 0;
    const properties = item.data?.props?.['properties'] as Record<string, unknown> | undefined;
    if (properties && (properties['mageArmour'] || properties['spellChanneling'])) return 0;
    return world.content.meditation.get(item.itemId) ?? 1;
  };
  let sum = wornArmour(world, mobile).reduce(
    (total, piece) => total + piece.rating * piece.scalar * hinders(piece.item),
    0,
  );
  const shield = withShield ? shieldOf(world, mobile) : undefined;
  if (shield) sum += shield.base * hinders(shield.item);
  return sum / 4;
}
