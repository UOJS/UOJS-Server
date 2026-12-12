import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Enslaved Gray Goblin, from Stygian Abyss on. Goes for people on sight.
 * Its body yields 1 meat. It rummages through corpses.
 * It carries thigh boots, and ribs, a shaft or a candle; three in ten carry a weapon, and one in five a bola ball.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('enslaved gray goblin', {
  name: 'Enslaved Gray Goblin',
  since: 'sa',
  bodies: [334],
  hits: [179, 179],
  damage: [5, 7],
  str: 321,
  dex: 64,
  int: 147,
  stepSeconds: 0.4,
  wrestling: 99,
  tactics: 90,
  anatomy: 82,
  skills: { 'Resisting Spells': 121.6 },
  armor: 28,
  resists: {
    physical: [50, 50],
    fire: [38, 38],
    cold: [32, 32],
    poison: [12, 12],
    energy: [11, 11],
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
