import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Enslaved Goblin Mage, from Stygian Abyss on. Goes for people on sight.
 * Its body yields 1 meat. It rummages through corpses.
 * It carries thigh boots, and ribs, a shaft or a candle; three in ten carry a weapon, and one in five a bola ball.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('enslaved goblin mage', {
  name: 'Enslaved Goblin Mage',
  since: 'sa',
  bodies: [334],
  hits: [174, 174],
  damage: [5, 7],
  str: 297,
  dex: 94,
  int: 510,
  stepSeconds: 0.4,
  wrestling: 103,
  tactics: 83,
  anatomy: 84,
  skills: { 'Resisting Spells': 135.6 },
  armor: 28,
  resists: {
    physical: [22, 22],
    fire: [36, 37],
    cold: [39, 39],
    poison: [43, 43],
    energy: [14, 14],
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
