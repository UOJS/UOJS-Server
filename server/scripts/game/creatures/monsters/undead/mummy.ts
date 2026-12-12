import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A mummy. Goes for people on sight.
 * No poison up to lesser harms it.
 * It carries five garlic and ten bandages.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('mummy', {
  name: 'a mummy',
  bodies: [154],
  hits: [208, 222],
  damage: [13, 23],
  str: 358,
  dex: 81,
  int: 33,
  stepSeconds: 0.8,
  wrestling: 43,
  tactics: 43,
  skills: { 'Resisting Spells': 27.6 },
  armor: 50,
  resists: {
    physical: [45, 55],
    fire: [10, 20],
    cold: [50, 60],
    poison: [20, 30],
    energy: [20, 30],
  },
  damageTypes: { physical: 40, cold: 60 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 0,
  sound: 471,
  loot: [
    ...lootPack('rich'),
    ...lootPack('gems'),
    ...lootPack('potions'),
    { item: 'garlic', amount: 5 },
    { item: 'bandage', amount: 10 },
  ],
});
