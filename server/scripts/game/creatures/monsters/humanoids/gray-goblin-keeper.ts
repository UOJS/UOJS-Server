import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A gray goblin keeper, from Stygian Abyss on. Goes for people on sight.
 * Its body yields 1 meat. It rummages through corpses.
 * It carries thigh boots, and ribs, a shaft or a candle; three in ten carry a weapon, and one in five a bola ball.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('gray goblin keeper', {
  name: 'a gray goblin keeper',
  since: 'sa',
  bodies: [723],
  hue: 0x76c,
  hits: [186, 186],
  damage: [5, 7],
  str: 326,
  dex: 79,
  int: 114,
  stepSeconds: 0.4,
  wrestling: 104,
  tactics: 87,
  anatomy: 87,
  skills: { 'Resisting Spells': 129.9 },
  armor: 28,
  resists: {
    physical: [45, 45],
    fire: [33, 33],
    cold: [25, 25],
    poison: [20, 20],
    energy: [10, 10],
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
