import { creature, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * A wyvern. Goes for people on sight, poisons with its blows (deadly).
 * No poison up to deadly harms it. Its body yields 10 meat, 20 hides.
 * It carries a lesser poison potion.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('wyvern', {
  name: 'a wyvern',
  bodies: [62],
  hits: [125, 141],
  damage: [8, 19],
  str: 221,
  dex: 163,
  int: 71,
  stepSeconds: 0.4,
  wrestling: 73,
  tactics: 78,
  skills: { Poisoning: 70.1, 'Resisting Spells': 72.6 },
  armor: 40,
  resists: {
    physical: [35, 45],
    fire: [30, 40],
    cold: [20, 30],
    poison: [90, 100],
    energy: [30, 40],
  },
  damageTypes: { physical: 50, poison: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 3,
  carves: { meat: 10, hides: 20 },
  sound: 362,
  sounds: { idle: 0x2d5, anger: 0x2ce, attack: 0x2c9, hurt: 0x2d1, death: 0x2cc },
  abilities: [poisonBite({ level: 3, chance: 0.5 })],
  loot: [
    ...lootPack('average'),
    ...lootPack('meager'),
    ...lootPack('medium scrolls'),
    { item: 'lesser poison potion' },
  ],
});
