import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A crystal elemental. Goes for people on sight, casts spells.
 * No poison up to lethal harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('crystal elemental', {
  name: 'a crystal elemental',
  bodies: [300],
  hits: [150, 150],
  damage: [10, 15],
  str: 148,
  dex: 58,
  int: 98,
  stepSeconds: 0.4,
  wrestling: 70,
  tactics: 80,
  skills: {
    'Evaluating Intelligence': 72.6,
    Magery: 72.6,
    Meditation: 70.1,
    'Resisting Spells': 85.1,
  },
  armor: 54,
  resists: {
    physical: [50, 60],
    fire: [40, 50],
    cold: [40, 50],
    poison: [100, 100],
    energy: [55, 70],
  },
  damageTypes: { physical: 80, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  sound: 278,
  abilities: [castsSpells()],
  loot: [...lootPack('rich'), ...lootPack('average')],
});
