import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A wanderer of the void. Goes for people on sight, casts spells.
 * No poison up to lethal harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('wanderer of the void', {
  name: 'a wanderer of the void',
  bodies: [316],
  hits: [351, 400],
  damage: [11, 13],
  str: 156,
  dex: 113,
  int: 346,
  stepSeconds: 0.4,
  wrestling: 65,
  tactics: 65,
  skills: {
    'Evaluating Intelligence': 65.1,
    Magery: 65.1,
    Meditation: 65.1,
    'Resisting Spells': 62.6,
  },
  armor: 44,
  resists: {
    physical: [40, 50],
    fire: [15, 25],
    cold: [40, 50],
    poison: [50, 75],
    energy: [40, 50],
  },
  damageTypes: { physical: 0, cold: 15, energy: 85 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  treasureLevel: 4,
  bleedImmune: true,
  poisonImmune: 4,
  sound: 377,
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich')],
  since: 'aos',
});
