import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * An abyssmal horror. Goes for people on sight, casts spells.
 * No poison up to lethal harms it.
 * From Mondain's Legacy on it attacks young players as it does anyone else.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('abysmal horror', {
  name: 'an abyssmal horror',
  bodies: [312],
  hits: [6000, 6000],
  damage: [13, 17],
  str: 411,
  dex: 86,
  int: 411,
  stepSeconds: 0.4,
  wrestling: 86,
  tactics: 100,
  skills: {
    'Resisting Spells': 118.8,
    Poisoning: 75,
    'Detecting Hidden': 100,
    Magery: 115.1,
    'Evaluating Intelligence': 200,
    Meditation: 200,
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
  poisonImmune: 4,
  sound: 1105,
  ignoresYoungProtection: true,
  abilities: [castsSpells()],
  loot: [...lootPack('ultra rich', 2)],
  since: 'aos',
});
