import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A gray goblin, from Stygian Abyss on. Goes for people on sight.
 * Its body yields 1 meat. It rummages through corpses.
 * It carries thigh boots, and ribs, a shaft or a candle; three in ten carry a weapon, and one in five a bola ball.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('gray goblin', {
  name: 'a gray goblin',
  since: 'sa',
  bodies: [723],
  hue: 0x76c,
  hits: [159, 194],
  damage: [5, 7],
  str: 293,
  dex: 71,
  int: 127,
  stepSeconds: 0.4,
  wrestling: 101,
  tactics: 85,
  anatomy: 85,
  skills: { 'Resisting Spells': 125 },
  armor: 28,
  resists: {
    physical: [40, 50],
    fire: [30, 40],
    cold: [25, 32],
    poison: [10, 19],
    energy: [10, 20],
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
