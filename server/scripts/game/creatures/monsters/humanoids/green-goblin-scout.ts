import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A green goblin scout, from Stygian Abyss on. Goes for people on sight.
 * Its body yields 1 meat. It rummages through corpses.
 * One in a hundred leaves a lucky coin.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('green goblin scout', {
  name: 'a green goblin scout',
  since: 'sa',
  bodies: [723],
  hits: [174, 198],
  damage: [5, 7],
  str: 293,
  dex: 72,
  int: 127,
  stepSeconds: 0.4,
  wrestling: 114,
  tactics: 84,
  anatomy: 84,
  skills: { 'Resisting Spells': 94.8 },
  resists: {
    physical: [41, 49],
    fire: [33, 39],
    cold: [26, 33],
    poison: [14, 20],
    energy: [11, 20],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 1 },
  sound: 1536,
  sounds: { idle: 0x600, anger: 0x600, attack: 0x5fd, hurt: 0x5ff, death: 0x5fe },
  loot: [...lootPack('meager'), { item: 'lucky coin', chance: 0.01 }],
});
