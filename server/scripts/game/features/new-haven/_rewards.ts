import type { Being, Thing } from '@uojs/server/scripting';
import type { Artifact } from '../../creatures/_paragon-artifacts.ts';

/**
 * What New Haven's quests give, from Mondain's Legacy on: the apprentices'
 * rewards, one for each skill its trainers teach (game/features/new-haven/quests.ts),
 * and the craftsmen's errands' satchels and keepsakes. The kinds are
 * game/features/new-haven/items.ts.
 *
 * The apprentices' arms, armour and jewels are each in the shape of an
 * artifact (game/creatures/_paragon-artifacts.ts): made on the plain thing it is (the Bulwark
 * Leggings ringmail legs, Heartseeker a composite bow), named by the client's
 * number, with its properties in this server's keys (game/items/_properties.ts) and what
 * its armour resists in place of its kind's. Every one of them is blessed.
 *
 * - The Escutcheon de Ariadne is a metal kite shield that needs 14 strength
 *   where one needs 45; nothing asks a shield's strength here, so that is
 *   all it would change.
 * - The Hallowed Spellbook holds the first four circles of Magery, and is a
 *   slayer of the undead (silver) for the spells cast from it.
 * - The Hammer of Hephaestus (an ancient smithy hammer of +10 Blacksmithy)
 *   and Jacob's Pickaxe (+10 Mining) have twenty uses and are never worn
 *   out: spent, they wait to recharge (1072306), the hammer regaining one use
 *   each five minutes and the pickaxe ten, never past twenty. The hammer
 *   cannot be taken in hand while spent.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export const NEW_HAVEN_ARTIFACTS: readonly Artifact[] = [
  {
    key: 'bulwark leggings',
    cliloc: 1077727,
    graphic: 0x13f0, // ringmail legs
    hues: [0],
    properties: { regenStam: 1, regenMana: 1 },
    baseResists: { physical: 9, fire: 5, cold: 5, poison: 5, energy: 3 },
  },
  {
    key: 'arms of armstrong',
    cliloc: 1077675,
    graphic: 0x13cd, // leather arms
    hues: [0],
    properties: { strBonus: 3, regenHits: 1 },
    baseResists: { physical: 6, fire: 6, cold: 5, poison: 5, energy: 5 },
  },
  {
    key: 'bracelet of resilience',
    cliloc: 1077627,
    graphic: 0x1086, // a gold bracelet
    hues: [0],
    properties: { defendChance: 5 },
    resists: { fire: 5, cold: 5, poison: 5, energy: 5 },
  },
  {
    key: 'tunic of guarding',
    cliloc: 1077693,
    graphic: 0x13cc, // a leather chest
    hues: [0],
    properties: { hitsBonus: 2, reflectPhysical: 5 },
    baseResists: { physical: 6, fire: 6, cold: 5, poison: 5, energy: 5 },
  },
  {
    key: 'healers touch',
    cliloc: 1077684,
    graphic: 0x13c6, // leather gloves
    hues: [0],
    properties: { stamBonus: 3, reflectPhysical: 5 },
    baseResists: { physical: 6, fire: 6, cold: 5, poison: 5, energy: 5 },
  },
  {
    key: 'churchills war mace',
    cliloc: 1078062,
    graphic: 0x1407, // a war mace
    hues: [0],
    properties: { hitChance: 5, swingSpeed: 10, damageIncrease: 25, lowerRequirements: 70 },
  },
  {
    key: 'gloves of safeguarding',
    cliloc: 1077614,
    graphic: 0x13c6, // leather gloves
    hues: [0],
    properties: { stamBonus: 3, regenHits: 1 },
    baseResists: { physical: 6, fire: 6, cold: 5, poison: 5, energy: 5 },
  },
  {
    key: 'philosophers hat',
    cliloc: 1077602,
    graphic: 0x1718, // a wizard's hat
    hues: [0],
    properties: { regenMana: 1, lowerReagentCost: 7 },
    baseResists: { physical: 5, fire: 5, cold: 9, poison: 5, energy: 5 },
  },
  {
    key: 'the dragons tail',
    cliloc: 1078015,
    graphic: 0x27a2, // a no-dachi
    hues: [0],
    properties: { hitLeechStam: 16, swingSpeed: 10, damageIncrease: 25 },
    durability: 80,
  },
  {
    key: 'jockles quicksword',
    cliloc: 1077666,
    graphic: 0x0f61, // a longsword
    hues: [0],
    properties: { hitChance: 5, swingSpeed: 10, damageIncrease: 25 },
  },
  {
    key: 'twilight jacket',
    cliloc: 1078183,
    graphic: 0x2793, // a leather ninja jacket
    hues: [0],
    properties: { reflectPhysical: 5 },
    baseResists: { physical: 6, fire: 12, cold: 3, poison: 3, energy: 3 },
  },
  {
    key: 'ember staff',
    cliloc: 1077582,
    graphic: 0x0e89, // a quarter staff
    hues: [0],
    properties: {
      hitFireball: 15,
      mageWeapon: 10,
      spellChanneling: 1,
      castSpeed: -1,
      lowerRequirements: 50,
    },
  },
  {
    key: 'ring of the savant',
    cliloc: 1077608,
    graphic: 0x108a, // a gold ring
    hues: [0],
    properties: { intBonus: 3, castRecovery: 1, castSpeed: 1 },
  },
  {
    key: 'recaros riposte',
    cliloc: 1078195,
    graphic: 0x1405, // a war fork
    hues: [0],
    properties: { hitChance: 5, swingSpeed: 10, damageIncrease: 25 },
  },
  {
    key: 'heartseeker',
    cliloc: 1078210,
    graphic: 0x26c2, // a composite bow
    hues: [0],
    properties: { hitChance: 5, swingSpeed: 10, damageIncrease: 25, lowerRequirements: 70 },
  },
  {
    key: 'silver serpent blade',
    cliloc: 1078163,
    graphic: 0x1401, // a kryss
    hues: [0],
    properties: { hitChance: 5, swingSpeed: 10, damageIncrease: 25 },
  },
  {
    key: 'clasp of concentration',
    cliloc: 1077695,
    graphic: 0x1f06, // a silver bracelet
    hues: [0],
    properties: { regenStam: 2, regenMana: 1 },
    resists: { fire: 5, cold: 5 },
  },
  {
    key: 'escutcheon de ariadne',
    cliloc: 1077694,
    graphic: 0x1b74, // a metal kite shield
    hues: [0x8a5],
    properties: { durabilityBonus: 49, reflectPhysical: 5, defendChance: 5 },
    baseResists: { physical: 5, energy: 1 },
  },
  {
    key: 'walkers leggings',
    cliloc: 1078222,
    graphic: 0x2791, // leather ninja pants
    hues: [0],
    baseResists: { physical: 10, fire: 6, cold: 6, poison: 3, energy: 3 },
  },
];

/** An apprentice's reward by its key. */
export const NEW_HAVEN_ARTIFACT = new Map(NEW_HAVEN_ARTIFACTS.map((one) => [one.key, one]));

/** The colours a satchel of New Haven's craftsmen is, one at random. */
export const SATCHEL_HUES: readonly number[] = [
  0x1c, 0x37, 0x71, 0x3a, 0x62, 0x44, 0x59, 0x13, 0x21, 0x3, 0xd, 0x3f,
];

/** The craftsmen's satchels: a backpack of one of the satchels' colours, holding what each trade's apprentice wants. */
export const SATCHELS: Readonly<
  Record<string, readonly (readonly [what: string | number, amount: number])[]>
> = {
  'fletchers satchel': [
    ['feather', 10],
    ['fletcher tools', 1],
  ],
  'chefs satchel': [
    ['sack of flour', 1],
    ['skillet', 1],
  ],
  'smiths satchel': [
    ['iron ingot', 10],
    ['smith hammer', 1],
  ],
  'lumberjacks satchel': [
    [0x0eed, 15], // gold
    ['hatchet', 1],
  ],
  'carpenters satchel': [
    ['board', 10],
    ['dovetail saw', 1],
  ],
  'miners quest satchel': [
    ['pickaxe', 1],
    ['pickaxe', 1],
  ],
  // And one of TINKERS_EXTRA.
  'tinkers satchel': [['tinker tools', 1]],
};
/** The tinker's satchel holds one of these besides its tools, by chance. */
export const TINKERS_EXTRA: readonly (readonly [what: string | number, amount: number])[] = [
  ['springs', 3],
  ['axle', 3],
  ['hinge', 3],
  [0x100e, 1], // a key
  ['scissors', 1],
];

/** How a tool that recharges does it: so many uses at most, regained so many at a time, the last time it did (by the wall clock, in milliseconds, so that it holds over a restart). */
export interface Recharge {
  readonly most: number;
  readonly by: number;
  readonly at: number;
}
/** How long a recharging tool takes to regain uses, in seconds. */
export const RECHARGE_SECONDS = 5 * 60;

const rechargeOf = (tool: Thing): Recharge | undefined => {
  const kept = tool.data['recharge'] as Recharge | undefined;
  return kept && typeof kept === 'object' && typeof kept.most === 'number' ? kept : undefined;
};

/** Marks a tool as one that recharges, full. */
export function makeRecharging(tool: Thing, most: number, by: number): void {
  tool.set('uses', most);
  tool.set('recharge', { most, by, at: Date.now() });
}

/**
 * A recharging tool's uses now, having regained what it has since it was
 * last spent below its most; undefined for any other tool.
 */
export function rechargedUses(tool: Thing): number | undefined {
  const recharge = rechargeOf(tool);
  if (!recharge) return undefined;
  const { uses, times } = regained(tool, recharge);
  if (times <= 0) return uses;
  // When it last recharged first: a change to its uses has its tooltip asked again.
  tool.set('recharge', { ...recharge, at: recharge.at + times * RECHARGE_SECONDS * 1000 });
  tool.set('uses', uses);
  return uses;
}

/** A recharging tool's uses now, as `rechargedUses` has them, without keeping what it regained: for its tooltip. */
export function usesNow(tool: Thing): number | undefined {
  const recharge = rechargeOf(tool);
  return recharge ? regained(tool, recharge).uses : undefined;
}

function regained(tool: Thing, recharge: Recharge): { uses: number; times: number } {
  const had = typeof tool.data['uses'] === 'number' ? tool.data['uses'] : recharge.most;
  if (had >= recharge.most) return { uses: had, times: 0 };
  const times = Math.max(0, Math.floor((Date.now() - recharge.at) / (RECHARGE_SECONDS * 1000)));
  return { uses: Math.min(recharge.most, had + times * recharge.by), times };
}

/**
 * Spends one of a recharging tool's uses, never wearing it out: false, and
 * "You must wait a moment for it to recharge.", where none is left.
 * Undefined for any other tool, which wears as tools do.
 */
export function spendRecharging(by: Being, tool: Thing): boolean | undefined {
  const recharge = rechargeOf(tool);
  if (!recharge) return undefined;
  const uses = rechargedUses(tool) ?? 0;
  if (uses <= 0) {
    by.tellCliloc(1072306); // You must wait a moment for it to recharge.
    return false;
  }
  // Its time to recharge is counted from the first use spent of a full tool.
  if (uses >= recharge.most) tool.set('recharge', { ...recharge, at: Date.now() });
  tool.set('uses', uses - 1);
  return true;
}

/** Whether a tool is a recharging one with no use left now. */
export const spent = (tool: Thing): boolean => rechargedUses(tool) === 0;
