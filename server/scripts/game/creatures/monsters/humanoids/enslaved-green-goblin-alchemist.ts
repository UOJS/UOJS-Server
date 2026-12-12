import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Green Goblin Alchemist, from Stygian Abyss on. Goes for people on sight.
 * Its body yields 1 meat. It rummages through corpses.
 * It carries thigh boots, and ribs, a shaft or a candle; three in ten carry a weapon, and one in five a bola ball.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('enslaved green goblin alchemist', {
  name: 'Green Goblin Alchemist',
  since: 'sa',
  bodies: [723],
  hits: [196, 196],
  damage: [5, 7],
  str: 289,
  dex: 72,
  int: 113,
  stepSeconds: 0.4,
  wrestling: 93,
  tactics: 79,
  anatomy: 0,
  skills: { 'Resisting Spells': 125.2 },
  armor: 28,
  resists: {
    physical: [45, 49],
    fire: [50, 53],
    cold: [25, 30],
    poison: [40, 42],
    energy: [15, 18],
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
