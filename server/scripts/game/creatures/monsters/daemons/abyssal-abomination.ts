import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * An Abyssal Abomination, from Stygian Abyss on. Goes for people on sight, casts spells.
 * No poison up to lethal harms it.
 * It attacks young players as it does anyone else.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('abyssal abomination', {
  name: 'an Abyssal Abomination',
  since: 'sa',
  bodies: [312],
  hue: 0x301,
  hits: [600, 750],
  damage: [13, 17],
  str: 411,
  dex: 86,
  int: 411,
  stepSeconds: 0.4,
  wrestling: 86,
  tactics: 100,
  skills: {
    Necromancy: 115.1,
    'Spirit Speak': 200,
    'Evaluating Intelligence': 200,
    Magery: 115.1,
    Meditation: 200,
    'Resisting Spells': 118.8,
  },
  armor: 54,
  resists: {
    physical: [30, 35],
    fire: [100, 100],
    cold: [50, 55],
    poison: [60, 65],
    energy: [77, 80],
  },
  damageTypes: { physical: 50, poison: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sound: 1105,
  ignoresYoungProtection: true,
  abilities: [castsSpells()],
  loot: [...lootPack('ultra rich', 2)],
});
