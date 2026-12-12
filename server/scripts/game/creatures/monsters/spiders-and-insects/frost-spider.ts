import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A frost spider. Goes for people on sight, hunts with its pack (arachnid).
 * It can be tamed, by a tamer of 74.7 or better.
 * It carries seven spiders' silk.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('frost spider', {
  name: 'a frost spider',
  bodies: [20],
  hits: [46, 60],
  damage: [6, 16],
  str: 88,
  dex: 136,
  int: 48,
  stepSeconds: 0.4,
  wrestling: 58,
  tactics: 43,
  skills: { 'Resisting Spells': 32.6 },
  armor: 28,
  resists: {
    physical: [25, 30],
    fire: [5, 10],
    cold: [40, 50],
    poison: [20, 30],
    energy: [10, 20],
  },
  damageTypes: { physical: 20, cold: 80 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 74.7,
  sound: 904,
  pack: 'arachnid',
  loot: [...lootPack('meager'), ...lootPack('poor'), { item: 0x0f8d, amount: 7 }],
});
