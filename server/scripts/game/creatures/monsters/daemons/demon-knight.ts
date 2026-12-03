import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A demon knight. Goes for people on sight, casts spells.
 * No poison up to lethal harms it.
 * From Mondain's Legacy on it attacks young players as it does anyone else.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('demon knight', {
  name: 'a demon knight',
  bodies: [318],
  hits: [30000, 30000],
  damage: [17, 21],
  str: 500,
  dex: 100,
  int: 1000,
  stepSeconds: 0.4,
  wrestling: 120,
  tactics: 100,
  skills: {
    Necromancy: 120,
    'Spirit Speak': 120,
    'Resisting Spells': 150,
    'Detecting Hidden': 100,
    Magery: 100,
    'Evaluating Intelligence': 100,
    Meditation: 120,
  },
  armor: 64,
  resists: {
    physical: [60, 70],
    fire: [50, 60],
    cold: [70, 80],
    poison: [70, 80],
    energy: [70, 80],
  },
  damageTypes: { physical: 20, fire: 20, cold: 20, poison: 20, energy: 20 },
  aggroRange: 10,
  poisonImmune: 4,
  sound: 357,
  ignoresYoungProtection: true,
  abilities: [castsSpells()],
  loot: [...lootPack('super boss', 2), ...lootPack('high scrolls', [6, 60])],
  since: 'aos',
});
