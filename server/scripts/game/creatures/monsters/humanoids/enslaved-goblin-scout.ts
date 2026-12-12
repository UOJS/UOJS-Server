import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Enslaved Goblin Scout, from Stygian Abyss on. Goes for people on sight.
 * Its body yields 1 meat. It rummages through corpses.
 * It carries thigh boots, and ribs, a shaft or a candle; three in ten carry a weapon, and one in five a bola ball.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('enslaved goblin scout', {
  name: 'Enslaved Goblin Scout',
  since: 'sa',
  bodies: [334],
  hits: [182, 182],
  damage: [5, 7],
  str: 320,
  dex: 74,
  int: 112,
  stepSeconds: 0.4,
  wrestling: 106,
  tactics: 83,
  anatomy: 86,
  skills: { 'Resisting Spells': 95 },
  armor: 28,
  resists: {
    physical: [42, 42],
    fire: [33, 33],
    cold: [30, 30],
    poison: [14, 14],
    energy: [18, 18],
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
