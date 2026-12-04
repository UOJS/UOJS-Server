import type { Being, Thing } from '@uojs/server/scripting';

/**
 * Item properties, from Age of Shadows on: what a magic weapon, a piece of
 * armour or a jewel adds to whoever wears it. Hit Chance Increase, Faster
 * Casting, a bonus to strength, a chance to cast Lightning on a blow.
 *
 * Each item keeps its own in its data, under \`properties\`, by the keys below,
 * and bonuses to skills under \`skillBonuses\`, by the skill's name. Someone's
 * total is the sum of what they wear (not what is in their pack). The rules
 * of Age of Shadows read the totals, each held at its cap where it has one
 * (game/combat/combat-rules-aos.ts, game/magic/magic-rules-aos.ts); item-properties.ts puts on what
 * changes the body itself (stats, hit points, skills, seeing in the dark); and
 * the tooltip says each in the client's own words (tooltips.ts).
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export interface PropertyInfo {
  /** The key it is kept under. */
  readonly key: string;
  /** What it is called, for staff. */
  readonly name: string;
  /** What it does and its cap, in a few words, for staff. */
  readonly about: string;
  /** The client's words for it in a tooltip, by number; its value fills the blank. */
  readonly cliloc: number;
  /** A property that is there or not, with no amount: its tooltip line has no number. */
  readonly flag?: true;
  /** The least and most staff may give one item. */
  readonly least: number;
  readonly most: number;
  /** The expansion it came with, where later than Age of Shadows: before it, it does nothing, is not said in a tooltip and cannot be given. */
  readonly since?: 'ml' | 'sa' | 'hs' | 'tol' | 'ej';
  /** Said in no line of its own (a Massive thing's strength and an Unwieldy one's weight say it). */
  readonly silent?: true;
}

const p = (
  key: string,
  name: string,
  cliloc: number,
  most: number,
  about: string,
  least = 0,
): PropertyInfo => ({ key, name, cliloc, most, least, about });
const flag = (key: string, name: string, cliloc: number, about: string): PropertyInfo => ({
  key,
  name,
  cliloc,
  most: 1,
  least: 0,
  flag: true,
  about,
});
/** One of a later expansion's. */
const of = (since: 'ml' | 'sa' | 'hs' | 'tol' | 'ej', info: PropertyInfo): PropertyInfo => ({
  ...info,
  since,
});

/** Stygian Abyss's eaters and resonances, by the kind of harm, with their words: "Fire Eater ~1_Val~%". */
const EATERS = [
  ['eaterKinetic', 'Kinetic Eater', 1113597, 'physical'],
  ['eaterFire', 'Fire Eater', 1113593, 'fire'],
  ['eaterCold', 'Cold Eater', 1113594, 'cold'],
  ['eaterPoison', 'Poison Eater', 1113595, 'poison'],
  ['eaterEnergy', 'Energy Eater', 1113596, 'energy'],
] as const;
const RESONANCES = [
  ['resonanceKinetic', 'Kinetic Resonance', 1113695, 'physical'],
  ['resonanceFire', 'Fire Resonance', 1113691, 'fire'],
  ['resonanceCold', 'Cold Resonance', 1113692, 'cold'],
  ['resonancePoison', 'Poison Resonance', 1113693, 'poison'],
  ['resonanceEnergy', 'Energy Resonance', 1113694, 'energy'],
] as const;
/** Each kind of harm's eater and resonance, by its key. */
export const EATER_OF: Readonly<Record<string, string>> = Object.fromEntries(
  EATERS.map(([key, , , kind]) => [kind, key]),
);
export const RESONANCE_OF: Readonly<Record<string, string>> = Object.fromEntries(
  RESONANCES.map(([key, , , kind]) => [kind, key]),
);
/** The caps of Stygian Abyss's properties, on what someone wears in all. */
export const SA_CAPS = {
  /** An eater of one kind, and Damage Eater (of all kinds). */
  eater: 30,
  eaterAll: 18,
  castingFocus: 12,
  resonance: 40,
} as const;

/** Every property there is, in the order of the number of their words, which is the order a tooltip gives them in. */
export const PROPERTIES: readonly PropertyInfo[] = [
  flag(
    'useBestSkill',
    'Use Best Weapon Skill',
    1060400,
    'The wielder fights with whichever of Swordsmanship, Mace Fighting and Fencing they are best at.',
  ),
  p(
    'damageIncrease',
    'Damage Increase',
    1060401,
    100,
    "Per cent more weapon damage; at most 100 in all, an exceptional weapon's 35 included.",
  ),
  p(
    'defendChance',
    'Defense Chance Increase',
    1060408,
    45,
    'Per cent harder to hit; at most 45 in all.',
  ),
  p(
    'enhancePotions',
    'Enhance Potions',
    1060411,
    50,
    'Per cent stronger potions: their healing, curing, stat and stamina, and the harm of an explosion (potions.ts).',
  ),
  p(
    'durabilityBonus',
    'Durability',
    1060410,
    100,
    'Per cent more condition it can have, set when it first takes a knock.',
  ),
  p('dexBonus', 'Dexterity Bonus', 1060409, 25, 'Points of dexterity while worn.', -25),
  p('hitDispel', 'Hit Dispel', 1060417, 100, 'Per cent chance a blow dispels a summoned creature.'),
  p(
    'hitColdArea',
    'Hit Cold Area',
    1060416,
    100,
    'Per cent chance a blow sends half its harm as cold to others close by.',
  ),
  p(
    'hitEnergyArea',
    'Hit Energy Area',
    1060418,
    100,
    'Per cent chance a blow sends half its harm as energy to others close by.',
  ),
  p(
    'hitFireArea',
    'Hit Fire Area',
    1060419,
    100,
    'Per cent chance a blow sends half its harm as fire to others close by.',
  ),
  p(
    'hitFireball',
    'Hit Fireball',
    1060420,
    100,
    'Per cent chance a blow casts Fireball on the target.',
  ),
  p('hitHarm', 'Hit Harm', 1060421, 100, 'Per cent chance a blow casts Harm on the target.'),
  of(
    'ej',
    p(
      'hitExplosion',
      'Hit Explosion',
      1158922,
      100,
      'From Endless Journey (the Whips of Plundering): per cent chance a blow sets off an Explosion on the target.',
    ),
  ),
  p(
    'hitLeechHits',
    'Hit Life Leech',
    1060422,
    100,
    'Per cent chance a blow gives the wielder back 30% of its harm as hit points.',
  ),
  p(
    'hitLightning',
    'Hit Lightning',
    1060423,
    100,
    'Per cent chance a blow casts Lightning on the target.',
  ),
  p(
    'hitLowerAttack',
    'Hit Lower Attack',
    1060424,
    100,
    'Per cent chance a blow makes the target 25% likelier to miss, for 10 seconds.',
  ),
  p(
    'hitLowerDefend',
    'Hit Lower Defense',
    1060425,
    100,
    'Per cent chance a blow makes the target 25% easier to hit, for 8 seconds.',
  ),
  p(
    'hitMagicArrow',
    'Hit Magic Arrow',
    1060426,
    100,
    'Per cent chance a blow casts Magic Arrow on the target.',
  ),
  p(
    'hitLeechMana',
    'Hit Mana Leech',
    1060427,
    100,
    'Per cent chance a blow gives the wielder 40% of its harm as mana.',
  ),
  p(
    'hitPhysicalArea',
    'Hit Physical Area',
    1060428,
    100,
    'Per cent chance a blow sends half its harm to others close by.',
  ),
  p(
    'hitPoisonArea',
    'Hit Poison Area',
    1060429,
    100,
    'Per cent chance a blow sends half its harm as poison to others close by.',
  ),
  p(
    'hitLeechStam',
    'Hit Stamina Leech',
    1060430,
    100,
    'Per cent chance a blow gives the wielder its harm as stamina.',
  ),
  p(
    'hitsBonus',
    'Hit Point Increase',
    1060431,
    25,
    'Points on the most hit points while worn.',
    -25,
  ),
  p('intBonus', 'Intelligence Bonus', 1060432, 25, 'Points of intelligence while worn.', -25),
  p(
    'lowerManaCost',
    'Lower Mana Cost',
    1060433,
    40,
    'Per cent off the mana a spell costs; at most 40 in all.',
  ),
  p(
    'lowerReagentCost',
    'Lower Reagent Cost',
    1060434,
    100,
    'Per cent chance a spell uses no reagents.',
  ),
  p(
    'lowerRequirements',
    'Lower Requirements',
    1060435,
    100,
    'Per cent off the strength the weapon needs.',
  ),
  p('luck', 'Luck', 1060436, 2000, 'Shown on the status bar; luckier loot from creatures.', -2000),
  flag('mageArmour', 'Mage Armor', 1060437, 'Armour that does not get in the way of meditation.'),
  p(
    'mageWeapon',
    'Mage Weapon',
    1060438,
    30,
    'The wielder fights with Magery if it is better than the weapon\'s skill; Magery is lowered by this much while it is held ("Mage Weapon -~1_val~ Skill"). It may be 0, lowering nothing ("-0": the Staff of the Magi); -1 takes it off.',
    -1,
  ),
  p('manaBonus', 'Mana Increase', 1060439, 25, 'Points on the most mana while worn.', -25),
  p('regenMana', 'Mana Regeneration', 1060440, 18, 'Mana comes back faster; at most 18 in all.'),
  flag('nightSight', 'Night Sight', 1060441, 'The wearer sees in the dark.'),
  p(
    'reflectPhysical',
    'Reflect Physical Damage',
    1060442,
    105,
    'Per cent of the physical harm of a blow sent back to whoever struck it.',
  ),
  p('regenStam', 'Stamina Regeneration', 1060443, 24, 'Stamina comes back faster.'),
  p('regenHits', 'Hit Point Regeneration', 1060444, 18, 'Hit points come back faster.'),
  p(
    'selfRepair',
    'Self Repair',
    1060450,
    10,
    'Now and then, as it is used, it mends two points of its own condition.',
  ),
  flag(
    'spellChanneling',
    'Spell Channeling',
    1060482,
    'It stays in hand when a spell is cast, and does not get in the way of meditation.',
  ),
  p('spellDamage', 'Spell Damage Increase', 1060483, 100, 'Per cent more harm from spells.'),
  p('stamBonus', 'Stamina Increase', 1060484, 25, 'Points on the most stamina while worn.', -25),
  p('strBonus', 'Strength Bonus', 1060485, 25, 'Points of strength while worn.', -25),
  p('swingSpeed', 'Swing Speed Increase', 1060486, 60, 'Per cent faster blows; at most 60 in all.'),
  p(
    'castRecovery',
    'Faster Cast Recovery',
    1060412,
    6,
    'Quarter seconds off the wait between spells.',
  ),
  p(
    'castSpeed',
    'Faster Casting',
    1060413,
    2,
    'Quarter seconds off casting a spell; at most 2 in all, Protection taking 2 off.',
    -2,
  ),
  p(
    'hitChance',
    'Hit Chance Increase',
    1060415,
    45,
    'Per cent likelier to hit; at most 45 in all.',
  ),
  of(
    'ml',
    flag(
      'balanced',
      'Balanced',
      1072792,
      "From Mondain's Legacy on, a two-handed bow's: it leaves a hand free for drinking a potion.",
    ),
  ),
  of(
    'ml',
    p(
      'velocity',
      'Velocity',
      1072793,
      50,
      "From Mondain's Legacy on, a bow's: the chance in a hundred that an arrow does three more harm for every tile it flew.",
    ),
  ),
  of(
    'ml',
    p(
      'lowerAmmoCost',
      'Lower Ammo Cost',
      1075208,
      100,
      "From Mondain's Legacy on, all worn together, while a quiver is worn: the chance in a hundred that a shot takes no arrow or bolt, so long as there is one to shoot (the Runed Driftwood Bow's 15, the Quiver of Infinity's 20).",
    ),
  ),
  of(
    'ml',
    p(
      'increasedKarmaLoss',
      'Increased Karma Loss',
      1075210,
      100,
      "From Mondain's Legacy on: per cent more karma lost for casting a Necromancy spell (the Ossian Grimoire's and the Cast-Off Zombie Skin's 5).",
    ),
  ),
  // Stygian Abyss's (sa-properties.ts): a weapon's,
  of(
    'sa',
    p(
      'splintering',
      'Splintering Weapon',
      1112857,
      100,
      "A weapon's: per cent chance a blow lodges a shard in the target, who bleeds (as from a Bleed Attack, begun again if bleeding already) and may only walk for four seconds; not again on them while it holds.",
    ),
  ),
  of(
    'sa',
    flag(
      'reactiveParalyze',
      'Reactive Paralyze',
      1112364,
      "A shield's or a two-handed weapon's: three times in ten that it parries a blow, the attacker is held fast, eight seconds less a tenth of their Resisting Spells (at least one; longer by a tenth of the bearer's Evaluating Intelligence above eighty).",
    ),
  ),
  of(
    'sa',
    flag(
      'bloodDrinker',
      'Blood Drinker',
      1113591,
      "A weapon's: what a Bleed Attack or a splinter it gave draws from the target heals its wielder.",
    ),
  ),
  of(
    'sa',
    p(
      'hitManaDrain',
      'Hit Mana Drain',
      1113699,
      100,
      "A weapon's: per cent chance a blow takes a fifth of its harm from the target's mana.",
    ),
  ),
  of(
    'sa',
    p(
      'hitFatigue',
      'Hit Fatigue',
      1113700,
      100,
      "A weapon's: per cent chance a blow takes a fifth of its harm from the target's stamina.",
    ),
  ),
  of(
    'sa',
    flag(
      'battleLust',
      'Battle Lust',
      1113710,
      "A weapon's: heavy blows taken (30 or more) build the wielder's lust, a point every two seconds to 15, losing one every six; their blows are harder by 1% a point for each foe they have attacked, at most 45% on a player and 90% on a creature.",
    ),
  ),
  of(
    'sa',
    p(
      'hitCurse',
      'Hit Curse',
      1113712,
      100,
      "A weapon's: per cent chance a blow curses the target as the Curse spell does, ten points off each stat for thirty seconds, and not again on them while it holds.",
    ),
  ),
  of(
    'sa',
    p(
      'soulCharge',
      'Soul Charge',
      1113630,
      100,
      "A shield's: per cent chance a blow or spell taken gives back 30% of its harm as mana; once in forty seconds.",
    ),
  ),
  ...EATERS.map(([key, name, cliloc, kind]) =>
    of(
      'sa',
      p(
        key,
        name,
        cliloc,
        SA_CAPS.eater,
        `Per cent of ${kind} harm taken healed three seconds later; at most ${SA_CAPS.eater} in all.`,
      ),
    ),
  ),
  of(
    'sa',
    p(
      'eaterDamage',
      'Damage Eater',
      1113598,
      SA_CAPS.eaterAll,
      `Per cent of any harm taken healed three seconds later, where no eater of its own kind is better; at most ${SA_CAPS.eaterAll} in all.`,
    ),
  ),
  ...RESONANCES.map(([key, name, cliloc, kind]) =>
    of(
      'sa',
      p(
        key,
        name,
        cliloc,
        SA_CAPS.resonance,
        `Per cent chance harm all of ${kind} does not break the spell being cast; at most ${SA_CAPS.resonance} in all.`,
      ),
    ),
  ),
  of(
    'sa',
    p(
      'castingFocus',
      'Casting Focus',
      1113696,
      SA_CAPS.castingFocus,
      `Per cent chance harm of any kind does not break the spell being cast; at most ${SA_CAPS.castingFocus} in all.`,
    ),
  ),
  // Publish 67 (August 2010), within Stygian Abyss's years: on the treasure chests' charged artifacts (game/features/treasure-maps/artifacts.ts).
  of(
    'sa',
    flag(
      'brittle',
      'Brittle',
      1116209,
      'It cannot be fortified with a powder of fortifying, nor imbued with Durability. (It may still be repaired: that is another, later property.)',
    ),
  ),
  // High Seas': the random item generator's drawbacks (Publishes 73 and 86, loot-revamp.ts) and a reforging's
  // (Publish 74, game/crafting/runic-reforging.ts), and the weapons' properties of its years.
  of(
    'hs',
    flag(
      'noRepair',
      'Cannot Be Repaired',
      1151782,
      'It cannot be repaired by any means (Fundamental reforging, Publish 74).',
    ),
  ),
  of(
    'hs',
    flag(
      'prized',
      'Prized',
      1154910,
      'Its insurance costs twice as much, and it cannot be blessed (Publish 86).',
    ),
  ),
  of(
    'hs',
    flag(
      'antique',
      'Antique',
      1076187,
      'It wears out faster, and takes a powder of fortifying three times only, each lowering its most durability: 250, 200, 150 (Publish 86).',
    ),
  ),
  of('hs', {
    ...flag(
      'massive',
      'Massive',
      0,
      'It needs 125 strength to wield or wear, which its strength requirement says (Publish 86).',
    ),
    silent: true,
  }),
  of('hs', {
    ...flag('unwieldy', 'Unwieldy', 0, 'It weighs 50 stones, which its weight says (Publish 86).'),
    silent: true,
  }),
  of(
    'hs',
    flag(
      'assassinHoned',
      'Assassin Honed',
      1152206,
      "A weapon's (Publish 74, Wrong's treasure room): a blow at a target facing the same way as its wielder is harder by 146 over the weapon's swing in seconds, in per cent; a bow's half the time. Named Assassin's Edge.",
    ),
  ),
  of(
    'hs',
    flag(
      'bane',
      'Bane',
      1154671,
      "A weapon's (Publish 83): a blow at a target below half its hit points does more, up to three tenths of its most hit points (350 at the most), the more the lower it is.",
    ),
  ),
  // Time of Legends': Doom's rework's weapons (Publish 96, tol-weapon-properties.ts).
  of(
    'tol',
    flag(
      'boneBreaker',
      'Bone Breaker',
      1157318,
      "A weapon's (Publish 96): while its wielder has 30 mana a blow takes it (less by Lower Mana Cost) for 50 more physical harm; two times in ten the target's stamina drains a tenth a second for four seconds, with no refresh potion, then they are spared it a minute. Not with a special move.",
    ),
  ),
  of(
    'tol',
    p(
      'hitSwarm',
      'Swarm',
      1157325,
      100,
      "A weapon's (Publish 96): per cent chance a blow sets a swarm of insects on the target, 10 physical harm every five seconds for fifteen, until they take fire harm or hold a torch. Not with a special move.",
    ),
  ),
  of(
    'tol',
    p(
      'hitSparks',
      'Sparks',
      1157326,
      100,
      "A weapon's (Publish 96): per cent chance a blow sets sparks on the target, 20 to 40 energy harm a second for five (twice that on a creature), what gets through given back to the wielder as mana; a player is spared it half a minute after. Not with a special move.",
    ),
  ),
].sort((a, b) => a.cliloc - b.cliloc);

/** Whether a property is of the world's era: Mondain's Legacy's, Stygian Abyss's and High Seas' only from them on. */
export const inEra = (
  info: PropertyInfo,
  atLeast: (era: 'ml' | 'sa' | 'hs' | 'tol' | 'ej') => boolean,
): boolean => info.since === undefined || atLeast(info.since);

export const PROPERTY = new Map(PROPERTIES.map((info) => [info.key, info]));

/** How many skills one item may raise, and by most. */
export const SKILL_BONUSES = 5;
export const SKILL_BONUS_MOST = 25;

/** Whether a layer is something worn (not a pack, a bank box, a mount or a shop's stock). */
const worn = (layer: number): boolean => layer >= 1 && layer <= 0x18 && layer !== 21;

/**
 * Properties that are there at 0: Mage Weapon, whose amount is how much
 * Magery it lowers, so that one of "Mage Weapon -0 Skill" (the Staff of the
 * Magi, the Swords of Prosperity) still makes its wielder fight with Magery.
 */
export const KEPT_AT_ZERO: ReadonlySet<string> = new Set(['mageWeapon']);

/** The properties one item has, by key: only those it has, and only numbers (a flag is 1). */
export function propertiesOf(thing: Thing): Record<string, number> {
  const kept = thing.data['properties'];
  const found: Record<string, number> = {};
  if (!kept || typeof kept !== 'object') return found;
  for (const [key, value] of Object.entries(kept as Record<string, unknown>)) {
    const amount = value === true ? 1 : value;
    if (
      PROPERTY.has(key) &&
      typeof amount === 'number' &&
      Number.isFinite(amount) &&
      (amount !== 0 || KEPT_AT_ZERO.has(key))
    )
      found[key] = amount;
  }
  return found;
}

/** The skills one item raises, by name. */
export function skillBonusesOf(thing: Thing): Record<string, number> {
  const kept = thing.data['skillBonuses'];
  const found: Record<string, number> = {};
  if (!kept || typeof kept !== 'object') return found;
  for (const [skill, value] of Object.entries(kept as Record<string, unknown>))
    if (typeof value === 'number' && Number.isFinite(value) && value !== 0) found[skill] = value;
  return found;
}

/** What someone wears that may have properties. */
export function gearOf(who: Being): Thing[] {
  return who.worn().flatMap((piece) => (worn(piece.layer) ? [piece.thing] : []));
}

/**
 * What spells and forms have laid on someone for a while, as properties are:
 * each laid under a name of its own in their data ("laid divine fury"), and
 * combined here.
 */
export function laidOf(who: Being, key: string): number {
  let total = 0;
  let curse = 0;
  const sharedCap = key === 'fireResistCap' || key === 'poisonResistCap';
  let now: number | undefined;
  for (const [name, value] of Object.entries(who.data)) {
    if (!name.startsWith('laid ') || !value || typeof value !== 'object') continue;
    // One whose time is up counts for nothing, though the timer that was to lift it was lost to a restart.
    const ends = (value as Record<string, unknown>)['ends'];
    if (typeof ends === 'number' && ends <= (now ??= who.engine.now())) continue;
    const amount = (value as Record<string, unknown>)[key];
    if (typeof amount !== 'number') continue;
    // Publish 96 uses the strongest of Curse and Corpse Skin for each resistance cap.
    // Older saves can still carry a Corpse Skin cap entry from before the ToL gate.
    if (sharedCap && name === 'laid corpse skin') {
      if (who.engine.era.atLeast('tol')) curse = Math.min(curse, amount);
    } else if (sharedCap && name === 'laid curse') {
      curse = Math.min(curse, amount);
    } else {
      total += amount;
    }
  }
  return total + curse;
}

/** Someone's total of a property: the sum of what they wear, and of what spells have laid on them. */
export function propertyOf(who: Being, key: string): number {
  let total = laidOf(who, key);
  for (const thing of gearOf(who)) total += propertiesOf(thing)[key] ?? 0;
  return total;
}
