import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A shadow knight. Goes for people on sight, casts spells.
 * No poison up to lethal harms it.
 * From Mondain's Legacy on it attacks young players as it does anyone else.
 * It came with Age of Shadows, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('shadow knight', {
  name: 'a shadow knight',
  since: 'aos',
  bodies: [311],
  hits: [5000, 5000],
  damage: [20, 30],
  str: 250,
  dex: 100,
  int: 110,
  stepSeconds: 0.4,
  wrestling: 100,
  tactics: 100,
  skills: {
    'Resisting Spells': 120,
    Poisoning: 80,
    'Detecting Hidden': 100,
    Hiding: 100,
    Magery: 100,
    'Evaluating Intelligence': 100,
    Meditation: 100,
  },
  armor: 54,
  resists: {
    physical: [90, 90],
    fire: [65, 65],
    cold: [75, 75],
    poison: [75, 75],
    energy: [55, 55],
  },
  damageTypes: { physical: 60, cold: 40 },
  aggroRange: 10,
  poisonImmune: 4,
  ignoresYoungProtection: true,
  abilities: [castsSpells()],
  loot: [...lootPack('ultra rich', 2)],
  sounds: { idle: 0x2ce, attack: 0x2c8, hurt: 0x2d1, death: 0x2c1 },
});
