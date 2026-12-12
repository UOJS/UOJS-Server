import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A gray goblin mage, from Stygian Abyss on. Goes for people on sight, casts spells.
 * Its body yields 1 meat. It rummages through corpses.
 * It carries thigh boots, and ribs, a shaft or a candle; three in ten carry a weapon, and one in five a bola ball.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('gray goblin mage', {
  name: 'a gray goblin mage',
  since: 'sa',
  bodies: [723],
  hue: 0x76c,
  hits: [129, 151],
  damage: [5, 7],
  str: 256,
  dex: 79,
  int: 475,
  stepSeconds: 0.4,
  wrestling: 97,
  tactics: 84,
  anatomy: 86,
  skills: { 'Resisting Spells': 144.5, Magery: 112.3, 'Evaluating Intelligence': 101.3 },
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
  abilities: [castsSpells()],
  loot: [
    ...lootPack('meager'),
    { item: ['scimitar', 'katana', 'war mace', 'war hammer', 'kryss', 'pitchfork'], chance: 0.3 },
    { item: 'thigh boots' },
    { item: [0x09f2, 'shaft', 'candle'] },
    { item: 'bola ball', chance: 0.2 },
  ],
});
