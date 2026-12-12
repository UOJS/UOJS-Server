import { creature, castsSpells, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * An acid elemental. Goes for people on sight, casts spells, poisons with its blows (lethal).
 * No poison up to lethal harms it.
 * It carries four nightshade.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('acid elemental', {
  name: 'an acid elemental',
  bodies: [158],
  hits: [196, 213],
  damage: [9, 15],
  str: 341,
  dex: 76,
  int: 283,
  stepSeconds: 0.4,
  wrestling: 80,
  tactics: 85,
  anatomy: 45,
  skills: {
    'Evaluating Intelligence': 87.6,
    Magery: 77.6,
    Meditation: 0,
    'Resisting Spells': 72.6,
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
  loot: [...lootPack('rich'), { item: 0x0f88, amount: 4 }],
});
