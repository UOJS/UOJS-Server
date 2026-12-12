import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Enslaved Green Goblin, from Stygian Abyss on. Goes for people on sight.
 * Its body yields 1 meat. It rummages through corpses.
 * It carries thigh boots, and ribs, a shaft or a candle; three in ten carry a weapon, and one in five a bola ball.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('enslaved green goblin', {
  name: 'Enslaved Green Goblin',
  since: 'sa',
  bodies: [334],
  hits: [184, 184],
  damage: [5, 7],
  str: 326,
  dex: 71,
  int: 126,
  stepSeconds: 0.4,
  wrestling: 99,
  tactics: 81,
  anatomy: 83,
  skills: { 'Resisting Spells': 122.3 },
  armor: 28,
  resists: {
    physical: [40, 40],
    fire: [38, 39],
    cold: [31, 32],
    poison: [12, 12],
    energy: [10, 11],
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
