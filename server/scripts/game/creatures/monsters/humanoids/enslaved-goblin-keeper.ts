import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Enslaved Goblin Keeper, from Stygian Abyss on. Goes for people on sight.
 * Its body yields 1 meat. It rummages through corpses.
 * It carries thigh boots, and ribs, a shaft or a candle; three in ten carry a weapon, and one in five a bola ball.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('enslaved goblin keeper', {
  name: 'Enslaved Goblin Keeper',
  since: 'sa',
  bodies: [334],
  hits: [174, 174],
  damage: [5, 7],
  str: 297,
  dex: 80,
  int: 118,
  stepSeconds: 0.4,
  wrestling: 100,
  tactics: 81,
  anatomy: 83,
  skills: { 'Resisting Spells': 121.9 },
  armor: 28,
  resists: {
    physical: [47, 47],
    fire: [37, 37],
    cold: [29, 29],
    poison: [10, 11],
    energy: [19, 19],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 1 },
  sound: 1536,
  sounds: { idle: 0x600, anger: 0x600, attack: 0x5fd, hurt: 0x5ff, death: 0x5fe },
  loot: [
    ...lootPack('meager'),
    { item: ['scimitar', 'katana', 'war mace', 'war hammer', 'kryss', 'pitchfork'], chance: 0.3 },
    { item: 'thigh boots' },
    { item: [0x09f2, 'shaft', 'candle'] },
    { item: 'bola ball', chance: 0.2 },
  ],
});
