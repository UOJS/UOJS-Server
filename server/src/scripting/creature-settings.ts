// The settings every creature has without its script asking for them: the
// numbers that make it weak or strong, slow or quick, poor or rich. They
// start as the script has them, and staff change them from the panel. Only
// what has been changed is laid over the script's own numbers, so a creature
// nobody has touched is exactly what its script says.

import { chasePaceOf, type CreatureDefinition } from '../world/creatures.ts';
import { SKILL_NAMES } from '../world/skills.ts';
import type { SettingSpec, SettingSpecs } from './api.ts';

const POISONS = ['none', 'lesser', 'regular', 'greater', 'deadly', 'lethal'] as const;

type Values = Readonly<Record<string, number | boolean | string>>;

const number = (
  label: string,
  value: number,
  min: number,
  max: number,
  more: { help?: string; step?: number; unit?: string } = {},
): SettingSpec => ({
  type: 'number',
  label,
  // What the script says is always allowed, however far outside the usual it is.
  default: more.step === undefined ? Math.round(value) : value,
  min: Math.min(min, Math.floor(value)),
  max: Math.max(max, Math.ceil(value)),
  ...more,
});

/** The key of the setting for one of a creature's skills, by the skill's number. */
const skillKey = (id: number | string): string => `skill${id}`;

/** What a creature of this description offers to be changed. One that cannot be harmed has no use for fighting numbers. */
export function creatureSettings(d: CreatureDefinition): SettingSpecs {
  const pace = {
    stepSeconds: number('Seconds for each step', d.stepMs / 1000, 0.1, 5, {
      step: 0.05,
      unit: 'seconds',
      help: 'How long it takes over a step when it wanders. Less is quicker.',
    }),
  };
  if (d.invulnerable) return pace;
  const specs: Record<string, SettingSpec> = {
    hitsMin: number('Hit points, at least', d.hits[0], 1, 60000, {
      help: 'Each one is made with hit points between the least and the most.',
    }),
    hitsMax: number('Hit points, at most', d.hits[1], 1, 60000),
    damageMin: number('Damage, at least', d.damage[0], 0, 500, {
      help: 'What a blow of its does before strength, skill and armour are counted.',
    }),
    damageMax: number('Damage, at most', d.damage[1], 0, 500),
    str: number('Strength', d.str ?? d.hits[1], 1, 5000, {
      help: 'Adds to what its blows do. As its script has it, or as many as its hit points where the script does not say.',
    }),
    dex: number('Dexterity', d.dex ?? 10, 1, 5000, { help: 'Its stamina.' }),
    int: number('Intelligence', d.int ?? 10, 1, 5000, { help: 'Its mana, for one that casts.' }),
    armor: number('Armour', d.armor ?? 0, 0, 200, {
      help: 'How much of a blow its hide or bones turn aside.',
    }),
    wrestling: number('Wrestling', d.wrestling, 0, 120, {
      step: 0.1,
      help: 'How well it hits, and how well it avoids being hit.',
    }),
    tactics: number('Tactics', d.tactics ?? 50, 0, 120, { step: 0.1 }),
    anatomy: number('Anatomy', d.anatomy ?? 0, 0, 120, { step: 0.1 }),
  };
  for (const [id, points] of Object.entries(d.skills ?? {}))
    specs[skillKey(id)] = number(SKILL_NAMES[Number(id)] ?? `Skill ${id}`, points, 0, 120, {
      step: 0.1,
    });
  Object.assign(specs, {
    swingSeconds: number('Seconds between blows', d.swingMs / 1000, 0.5, 10, {
      step: 0.05,
      unit: 'seconds',
    }),
    ...pace,
    chaseSeconds: number('Seconds for each step in a chase', (d.chaseMs ?? 0) / 1000, 0, 5, {
      step: 0.05,
      unit: 'seconds',
      help: 'How long it takes over a step when it is after someone, or runs from them. Less is quicker: a player on foot walks a step in 0.4 and runs one in 0.2. Never less than 0.1. Nothing, to go by its dexterity (before Age of Shadows, by its kind).',
    }),
    aggroRange: number('How far it sees people to go for', d.aggroRange, 0, 18, {
      unit: 'tiles',
      help: 'Nothing, for one that fights only when it is attacked.',
    }),
    flees: number('Runs when its health is down to', Math.round((d.flees ?? 0) * 100), 0, 100, {
      unit: '%',
      help: 'Nothing, for one that fights to the death.',
    }),
    poisonImmune: {
      type: 'choice',
      label: 'The strongest poison that does nothing to it',
      default: POISONS[(d.poisonImmune ?? -1) + 1] ?? 'none',
      options: POISONS,
    },
    goldMin: number('Gold, at least', d.gold?.[0] ?? 0, 0, 100000, {
      help: 'Left on its corpse, over and above its loot.',
    }),
    goldMax: number('Gold, at most', d.gold?.[1] ?? 0, 0, 100000),
  } satisfies Record<string, SettingSpec>);
  if (d.taming !== undefined) {
    specs['taming'] = number('Animal Taming needed to tame it', d.taming, -30, 120, { step: 0.1 });
    specs['petSlots'] = number("Places it takes among a master's pets", d.petSlots ?? 1, 1, 5);
  }
  return specs;
}

/** A creature's description with what staff have changed laid over it. Each setting that is still as offered leaves the description alone. */
export function withCreatureSettings(
  d: CreatureDefinition,
  offered: SettingSpecs,
  now: Values,
): CreatureDefinition {
  const changed = (key: string): number | undefined => {
    const value = now[key];
    return offered[key] !== undefined && typeof value === 'number' && value !== offered[key].default
      ? value
      : undefined;
  };
  /** A least and a most, of which either may have been changed: put in order, in case they were crossed. */
  const pair = (
    least: string,
    most: string,
    was: readonly [number, number] | undefined,
  ): readonly [number, number] | undefined => {
    const [a, b] = [changed(least), changed(most)];
    if (a === undefined && b === undefined) return undefined;
    const [low, high] = [a ?? was?.[0] ?? 0, b ?? was?.[1] ?? 0];
    return [Math.min(low, high), Math.max(low, high)];
  };
  const out: { -readonly [K in keyof CreatureDefinition]: CreatureDefinition[K] } = { ...d };
  const [hits, damage, gold] = [
    pair('hitsMin', 'hitsMax', d.hits),
    pair('damageMin', 'damageMax', d.damage),
    pair('goldMin', 'goldMax', d.gold),
  ];
  if (hits) out.hits = hits;
  if (damage) out.damage = damage;
  if (gold) {
    if (gold[1] > 0) out.gold = gold;
    else delete out.gold;
  }
  for (const key of [
    'str',
    'dex',
    'int',
    'armor',
    'wrestling',
    'tactics',
    'anatomy',
    'taming',
    'petSlots',
  ] as const) {
    const value = changed(key);
    if (value !== undefined) out[key] = value;
  }
  const skills = Object.keys(d.skills ?? {}).flatMap((id) =>
    changed(skillKey(id)) === undefined ? [] : [[id, changed(skillKey(id))] as const],
  );
  if (skills.length > 0) out.skills = { ...d.skills, ...Object.fromEntries(skills) };
  const [swing, step, chase, aggro, flees] = [
    changed('swingSeconds'),
    changed('stepSeconds'),
    changed('chaseSeconds'),
    changed('aggroRange'),
    changed('flees'),
  ];
  if (swing !== undefined) out.swingMs = Math.round(swing * 1000);
  if (step !== undefined) out.stepMs = Math.round(step * 1000);
  if (chase !== undefined) {
    const pace = chasePaceOf(chase);
    if (pace !== undefined) out.chaseMs = pace;
    else delete out.chaseMs;
  }
  if (aggro !== undefined) {
    out.aggroRange = aggro;
    // Named red if it goes for people and grey if it only fights back, as its script would have had it.
    if (!d.invulnerable && (d.notoriety === 6 || d.notoriety === 3))
      out.notoriety = aggro > 0 ? 6 : 3;
  }
  if (flees !== undefined) {
    if (flees > 0) out.flees = flees / 100;
    else delete out.flees;
  }
  const poison = now['poisonImmune'];
  if (
    offered['poisonImmune'] !== undefined &&
    typeof poison === 'string' &&
    poison !== offered['poisonImmune'].default
  ) {
    const level = POISONS.indexOf(poison as (typeof POISONS)[number]) - 1;
    if (level >= 0) out.poisonImmune = level;
    else delete out.poisonImmune;
  }
  return out;
}
