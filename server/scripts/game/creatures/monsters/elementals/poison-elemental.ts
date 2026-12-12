import { creature, castsSpells, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * A poison elemental. Goes for people on sight, casts spells, poisons with its blows (lethal).
 * No poison up to lethal harms it.
 * It carries four nightshade and a lesser poison potion.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('poison elemental', {
  name: 'a poison elemental',
  bodies: [162],
  hits: [256, 309],
  damage: [12, 18],
  str: 471,
  dex: 176,
  int: 398,
  stepSeconds: 0.4,
  wrestling: 80,
  tactics: 90,
  skills: {
    'Evaluating Intelligence': 87.6,
    Magery: 87.6,
    Meditation: 100.1,
    Poisoning: 95.1,
    'Resisting Spells': 100.1,
  },
  armor: 70,
  resists: {
    physical: [60, 70],
    fire: [20, 30],
    cold: [20, 30],
    poison: [100, 100],
    energy: [40, 50],
  },
  damageTypes: { physical: 10, poison: 90 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  sound: 263,
  abilities: [castsSpells(), poisonBite({ level: 4, chance: 0.75 })],
  loot: [
    ...lootPack('filthy rich'),
    ...lootPack('rich'),
    ...lootPack('medium scrolls'),
    { item: 'nightshade', amount: 4 },
    { item: 'lesser poison potion' },
  ],
});
