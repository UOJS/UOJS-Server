import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A parasitic eel. Goes for people on sight, casts spells.
 * No poison harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('parasitic eel', {
  name: 'a parasitic eel',
  bodies: [52],
  hits: [100, 100],
  damage: [4, 12],
  str: 103,
  dex: 200,
  int: 30,
  stepSeconds: 0.4,
  wrestling: 61,
  tactics: 0,
  anatomy: 1,
  skills: {
    'Resisting Spells': 107,
    Magery: 66.3,
    'Evaluating Intelligence': 66.8,
    Meditation: 100,
  },
  resists: {
    physical: [20, 20],
    fire: [10, 25],
    cold: [10, 25],
    poison: [99, 99],
    energy: [5, 10],
  },
  damageTypes: { physical: 25, cold: 25, poison: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  swims: true,
  waterOnly: true,
  poisonImmune: 4,
  sound: 589,
  abilities: [castsSpells()],
  loot: [...lootPack('filthy rich')],
  since: 'hs',
});
