import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * An interred grizzle, from Mondain's Legacy on. Goes for people on sight, casts spells.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('interred grizzle', {
  name: 'an interred grizzle',
  since: 'ml',
  bodies: [259],
  hits: [1500, 1500],
  damage: [16, 19],
  str: 476,
  dex: 226,
  int: 826,
  stepSeconds: 0.4,
  wrestling: 107,
  tactics: 105,
  anatomy: 0,
  skills: {
    Meditation: 80.9,
    'Evaluating Intelligence': 75.9,
    Magery: 86.7,
    Poisoning: 0,
    'Resisting Spells': 83.8,
  },
  resists: {
    physical: [35, 55],
    fire: [20, 65],
    cold: [55, 80],
    poison: [20, 35],
    energy: [60, 80],
  },
  damageTypes: { physical: 30, fire: 70 },
  aggroRange: 10,
  sounds: { idle: 0x582, anger: 0x581, attack: 0x580, hurt: 0x583, death: 0x584 },
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich')],
});
