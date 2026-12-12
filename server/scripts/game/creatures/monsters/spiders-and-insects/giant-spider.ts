import { creature, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * A giant spider. Goes for people on sight, poisons with its blows (regular), hunts with its pack (arachnid).
 * No poison up to regular harms it. It can be tamed, by a tamer of 59.1 or better.
 * It carries five spiders' silk.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('giant spider', {
  name: 'a giant spider',
  bodies: [28],
  hits: [46, 60],
  damage: [5, 13],
  str: 88,
  dex: 86,
  int: 48,
  stepSeconds: 0.4,
  wrestling: 58,
  tactics: 43,
  skills: { Poisoning: 70.1, 'Resisting Spells': 32.6 },
  armor: 16,
  resists: { physical: [15, 20], poison: [25, 35] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 59.1,
  poisonImmune: 1,
  sound: 904,
  pack: 'arachnid',
  abilities: [poisonBite({ level: 1, chance: 0.5 })],
  loot: [...lootPack('poor'), { item: 0x0f8d, amount: 5 }],
});
