import { creature, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * A giant black widow. Goes for people on sight, poisons with its blows (deadly).
 * No poison up to deadly harms it.
 * It carries five spiders' silk and two lesser poison potions.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('giant black widow', {
  name: 'a giant black widow',
  bodies: [157],
  hits: [46, 60],
  damage: [5, 17],
  str: 88,
  dex: 106,
  int: 48,
  stepSeconds: 0.4,
  wrestling: 78,
  tactics: 73,
  anatomy: 53,
  skills: { Poisoning: 70.1, 'Resisting Spells': 52.6 },
  armor: 24,
  resists: {
    physical: [20, 30],
    fire: [10, 20],
    cold: [10, 20],
    poison: [50, 60],
    energy: [10, 20],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 3,
  sound: 904,
  abilities: [poisonBite({ level: 3, chance: 0.5 })],
  loot: [
    ...lootPack('average'),
    { item: 0x0f8d, amount: 5 },
    { item: 'lesser poison potion' },
    { item: 'lesser poison potion' },
  ],
});
