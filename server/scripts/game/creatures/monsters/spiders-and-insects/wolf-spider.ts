import { creature, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * A Wolf spider, from Stygian Abyss on. Goes for people on sight, poisons with its blows (regular), hunts with its pack (arachnid).
 * No poison up to regular harms it. It can be tamed, by a tamer of 59.1 or better.
 * It carries eight spiders' silk.
 * One in a hundred leaves a lucky coin.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('wolf spider', {
  name: 'a Wolf spider',
  since: 'sa',
  bodies: [736],
  hue: 0x0,
  hits: [150, 160],
  damage: [15, 18],
  str: 247,
  dex: 155,
  int: 298,
  stepSeconds: 0.4,
  wrestling: 85,
  tactics: 90,
  anatomy: 85,
  skills: { 'Resisting Spells': 67.5, Poisoning: 69.8, Hiding: 107.5, Stealth: 107.5 },
  resists: {
    physical: [30, 35],
    fire: [20, 30],
    cold: [25, 35],
    poison: [100, 100],
    energy: [25, 35],
  },
  damageTypes: { physical: 70, poison: 30 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 59.1,
  petSlots: 2,
  poisonImmune: 1,
  sounds: { idle: 0x645, anger: 0x642, hurt: 0x644, death: 0x643 },
  pack: 'arachnid',
  abilities: [poisonBite({ level: 1, chance: 0.5 })],
  loot: [
    ...lootPack('rich'),
    ...lootPack('gems', 2),
    { item: "spiders' silk", amount: 8 },
    { item: 'lucky coin', chance: 0.01 },
  ],
});
